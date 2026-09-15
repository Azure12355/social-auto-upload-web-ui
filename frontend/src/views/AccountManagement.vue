<template>
  <div class="account-management">
    <section class="account-filter-panel">
    <div class="page-header">
      <div class="header-content">
        <div class="header-text">
          <h1>账号管理</h1>
          <div class="account-health-filters" aria-label="按登录状态筛选">
            <button v-for="item in statusOptions" :key="item.value" :class="['health-filter', item.tone, { selected: statusFilter === item.value }]" :aria-pressed="statusFilter === item.value" @click="statusFilter = item.value">
              <span>{{ item.label }}</span><strong>{{ item.count }}</strong>
            </button>
          </div>
        </div>
        <div class="header-actions">
          <el-button type="primary" class="add-btn" @click="handleAddAccount">
            <el-icon><Plus /></el-icon>
            添加账号
          </el-button>
          <el-button class="add-btn import-btn" @click="handleImportAccount">
            <el-icon><Upload /></el-icon>
            导入账号
          </el-button>
        </div>
      </div>
    </div>

    <!-- 搜索栏 -->
    <div class="search-bar">
      <el-input
        v-model="searchKeyword"
        placeholder="搜索名称或账号..."
        prefix-icon="Search"
        clearable
        class="search-input"
      />
      <el-select v-model="sortOrder" class="sort-filter" aria-label="账号排序">
        <el-option label="默认排序" value="default" />
        <el-option label="异常账号优先" value="status" />
        <el-option label="按账号名称" value="name" />
      </el-select>
      <el-button v-if="hasActiveFilters" class="reset-filter-btn" @click="resetFilters"><el-icon><Close /></el-icon>重置筛选</el-button>
      <div class="toolbar-actions">
      <el-button class="refresh-btn" @click="fetchAccountsQuick" :loading="appStore.isAccountRefreshing">
        <el-icon><Refresh /></el-icon>
        刷新列表
      </el-button>
      <el-button class="check-all-btn" @click="fetchAccounts" :loading="appStore.isAccountRefreshing">
        <el-icon v-if="!appStore.isAccountRefreshing"><Loading /></el-icon>
        批量检查
      </el-button>
      <el-button class="batch-tag-btn" @click="batchTagDialogVisible = true">
        <el-icon><CollectionTag /></el-icon>
        批量标签
      </el-button>
      </div>
    </div>

    <!-- 标签筛选 -->
    <div v-if="tagFilterOptions.length > 0" class="tag-filter-bar">
      <button
        :class="['tag-filter-item', { active: !activeTagId }]"
        @click="activeTagId = null"
      >全部标签</button>
      <button
        v-for="tag in tagFilterOptions"
        :key="tag.id"
        :class="['tag-filter-item', { active: activeTagId === tag.id }]"
        @click="activeTagId = activeTagId === tag.id ? null : tag.id"
      >
        <span class="tag-dot" :style="{ background: tag.color }"></span>
        {{ tag.name }}
      </button>
    </div>

    </section>
    <div class="account-workspace">
      <aside class="account-platform-sidebar">
        <h2>快捷筛选</h2>
    <!-- 平台筛选标签 -->
    <div class="platform-tabs" aria-label="按平台筛选">
      <button
        v-for="tab in filterOptions"
        :key="tab.value"
        :class="['tab-item', { active: activeTab === tab.value }]"
        :aria-pressed="activeTab === tab.value"
        @click="activeTab = tab.value"
      >
        <img v-if="tab.value !== 'all' && getPlatformLogo(tab.value)" :src="getPlatformLogo(tab.value)" class="filter-platform-icon" alt="" /><el-icon v-else><Folder /></el-icon>
        <span class="platform-filter-copy">
          <span class="tab-label">{{ tab.value === 'all' ? '全部平台' : tab.label }}</span>
          <span class="platform-filter-description">{{ tab.count }} 个账号 · <span :class="tab.abnormal ? 'filter-health-error' : 'filter-health-normal'">{{ tab.abnormal ? `${tab.abnormal} 个异常` : '暂无异常账号' }}</span></span>
        </span>
      </button>
    </div>

      </aside>
      <section class="account-list-panel" aria-label="账号列表">
        <div class="account-list-heading"><h2>{{ activeTab === 'all' ? '全部账号' : activeTab }}</h2><span>{{ filteredAccounts.length }} 个账号</span></div>
    <!-- 账号卡片列表 -->
    <div v-if="filteredAccounts.length > 0" class="account-grid">
      <div
        v-for="account in filteredAccounts"
        :key="account.id"
        :data-account-id="account.id"
        :class="['account-card', `platform-${getPlatformClass(account.platform)}`]"
      >
        <!-- 卡片主体：头像 + 用户信息 -->
        <div class="card-body">
          <img :src="proxyAvatar(account.avatar) || getDefaultAvatar(account.name)" class="user-avatar" />
          <div class="user-info">
            <div class="account-identity-heading">
              <span class="user-name" :title="account.name">{{ account.name }}</span>
              <img v-if="getPlatformLogo(account.platform)" :src="getPlatformLogo(account.platform)" class="identity-platform-icon" :alt="account.platform" />
              <span class="account-platform-tag" :style="{ '--platform-color': getPlatformColor(account.platform) }">{{ account.platform }}</span>
              <span class="account-status-tag" :class="getStatusClass(account.status)" title="展示最近一次记录的登录状态"><CircleCheck v-if="account.status === '正常'" :size="14" aria-hidden="true" /><CircleAlert v-else-if="account.status !== '验证中'" :size="14" aria-hidden="true" />{{ account.status === '正常' ? '登录状态正常' : account.status === '验证中' ? '待验证' : '登录已失效' }}</span>
              <el-tag v-if="isAccountDisabled(account)" type="info" size="small">已拉黑</el-tag>
            </div>
            <span class="account-identifier">账号 ID：{{ account.platformAccountId || '暂未获取' }}</span>
            <el-tooltip :content="account.description || '暂无账号简介'" placement="top" :show-after="300">
              <p class="account-description" tabindex="0">{{ account.description || '暂无账号简介' }}</p>
            </el-tooltip>
          </div>
        </div>

        <!-- 标签行(独立一行,溢出跑马灯) -->
        <!-- 账号运营数据(stats JSON),按 SORT 升序,最多展示 4 块,超过走悬浮窗 -->
        <div class="account-summary-right">
        <div class="account-stats-row" :class="{ 'has-overflow': getExtraStats(account).length > 0 }">
          <!-- 存量数据无运营数据:显示占位提示,引导用户点同步 -->
          <div v-if="!sortStats(account?.stats).length" class="stat-block-empty">
            <el-icon class="empty-icon"><Clock /></el-icon>
            <span class="empty-text">暂无运营数据，可点击同步获取</span>
          </div>

          <template v-for="(item, idx) in getVisibleStats(account)" :key="`${account.id}-${item.NAME}-${idx}`">
            <div
              class="stat-block"
              :class="[`stat-block-${item.ICON}`, { 'is-empty': !Number(item.COUNT) }]"
              :title="item.NAME"
            >
              <div class="stat-icon-wrap">
                <component :is="getIconComponent(item.ICON)" />
              </div>
              <div class="stat-value">{{ formatStat(item.COUNT) }}</div>
              <div class="stat-label">{{ item.NAME }}</div>
            </div>
          </template>

          <!-- 超出卡片显示位数的(超过 visible count),用"更多"占位 + 原生 CSS hover 浮窗;
             浮窗在卡片 DOM 内,完全自控,不受全局 popper 样式影响。
             浮窗位置由 JS 在 mouseenter 时计算,避免最右侧卡片溢出视口触发横向滚动条 -->
          <div
            v-if="sortStats(account?.stats).length > getVisibleCount(account)"
            class="stat-block stat-block-more stats-more-wrap"
            @mouseenter="handleStatsHover"
          >
            <div class="stat-icon-wrap">
              <Ellipsis />
            </div>
            <div class="stat-value">+{{ sortStats(account?.stats).length - getVisibleCount(account) }}</div>
            <div class="stat-label">更多</div>

            <!-- 悬浮浮窗:绝对定位在 stat-block 上方 -->
            <div class="stats-more-popover">
              <div
                v-for="(item, idx) in getExtraStats(account)"
                :key="`extra-${item.NAME}-${idx}`"
                class="stats-more-item"
              >
                <span class="name">{{ item.NAME }}</span>
                <strong class="value">{{ formatStat(item.COUNT) }}</strong>
              </div>
            </div>
          </div>
        </div>
        <!-- 卡片底部：操作按钮 -->
        <div class="card-footer">
          <div class="card-actions">
            <button
              v-if="account.status === '异常'"
              class="action-btn login"
              :class="{ 'is-blacklisted': isAccountDisabled(account) }"
              :disabled="isAccountDisabled(account)"
              :title="isAccountDisabled(account) ? '该渠道已被加入黑名单,请先在系统设置中移除' : ''"
              @click="handleReLogin(account)"
            >
              <el-icon><Key /></el-icon>
              {{ isAccountDisabled(account) ? '已拉黑' : '登录' }}
            </button>
            <button v-else class="action-btn check" @click="handleCheckAccount(account)" :disabled="checkingIds.has(account.id)">
              <el-icon v-if="checkingIds.has(account.id)" class="is-loading"><Loading /></el-icon>
              <template v-else>
                <el-icon><Check /></el-icon>
                检查
              </template>
            </button>
            <button
              class="action-btn sync"
              :class="{ 'is-blacklisted': isAccountDisabled(account) }"
              :disabled="isAccountDisabled(account) || account.status === '异常' || syncingIds.has(account.id)"
              :title="isAccountDisabled(account) ? '该渠道已被加入黑名单,请先在系统设置中移除' : ''"
              @click="handleSyncProfile(account)"
            >
              <el-icon v-if="syncingIds.has(account.id)" class="is-loading"><Loading /></el-icon>
              <template v-else>
                <el-icon><Refresh /></el-icon>
                同步
              </template>
            </button>
            <button
              class="action-btn creator"
              :class="{ 'is-blacklisted': isAccountDisabled(account) }"
              :disabled="isAccountDisabled(account) || account.status === '异常'"
              :title="isAccountDisabled(account) ? '该渠道已被加入黑名单,请先在系统设置中移除' : ''"
              @click="handleOpenCreatorCenter(account)"
            >
              <el-icon><Link /></el-icon>
              创作中心
            </button>
            <button class="action-btn delete" @click="handleDelete(account)">
              <el-icon><Delete /></el-icon>
              删除
            </button>
          </div>
        </div>
        </div>
        <div class="account-tags-row">
          <span class="account-tags-label">标签:</span>
          <div
            v-if="account.tags && account.tags.length > 0"
            :class="['account-tags-viewport', { 'is-overflow': tagOverflowMap[account.id] }]"
          >
            <div
              class="account-tags-track"
              :class="{ marquee: tagOverflowMap[account.id] }"
            >
              <span
                v-for="tag in tagOverflowMap[account.id] ? [...account.tags, ...account.tags] : account.tags"
                :key="tag.id + '-' + (tagOverflowMap[account.id] ? 'b' : 'a')"
                class="account-tag"
                :style="{ borderColor: tag.color, color: tag.color }"
              >
                {{ tag.name }}
                <span
                  class="account-tag-remove"
                  title="从该账号移除此标签"
                  @click.stop="handleRemoveAccountTag(account, tag)"
                >×</span>
              </span>
            </div>
          </div>
          <TagPopover
            :visible="tagPopoverVisible && tagPopoverAccountId === account.id"
            :account-id="account.id"
            :selected-tags="account.tags || []"
            @update:visible="tagPopoverVisible = $event"
            @changed="onTagChanged"
          >
            <button class="tag-add-btn" @click.stop="openTagPopover(account.id)">
              <el-icon><Plus /></el-icon>
            </button>
          </TagPopover>
        </div>

      </div>
    </div>

    <!-- 空状态 -->
    <div v-else class="empty-state">
      <div class="empty-content">
        <el-icon class="empty-icon"><Folder /></el-icon>
        <h3>{{ accountStore.accounts.length ? '未找到匹配账号' : '暂无账号数据' }}</h3>
        <p>{{ accountStore.accounts.length ? '请调整平台、状态、标签或搜索条件' : '点击上方"添加账号"开始绑定你的第一个平台账号' }}</p>
        <el-button v-if="!accountStore.accounts.length" type="primary" @click="handleAddAccount">
          <el-icon><Plus /></el-icon>
          添加账号
        </el-button>
      </div>
    </div>

      </section>
    </div>

    <!-- 添加/重新登录账号对话框 -->
    <LoginDialog
      v-model="loginDialogVisible"
      :mode="loginMode"
      :account="reloginAccount"
      @success="onLoginSuccess"
      @fail="onLoginFail"
    />

    <!-- 批量设置标签对话框 -->
    <BatchTagDialog
      v-model="batchTagDialogVisible"
      @done="onBatchTagDone"
    />

    <!-- 批量检查对话框（复用发布前检查的 4 阶段进度 + 失效自动重登） -->
    <PrePublishCheckDialog
      ref="prePublishCheckRef"
      v-model="prePublishCheckVisible"
      mode="account-check"
    />

    <!-- 导入账号对话框：粘贴 cookie 字符串 → 后端 4 步进度 -->
    <el-dialog
      v-model="importDialogVisible"
      :show-close="!importStarted || importDone"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      :width="importStarted ? '520px' : '800px'"
      :style="{ background: '#fff', maxWidth: 'calc(100vw - 24px)' }"
      align-center
      class="import-account-dialog"
      @close="closeImportDialog"
    >
      <template #header>
        <div class="import-dialog-header">
          <div class="import-dialog-title">
            <el-icon class="title-icon"><Upload /></el-icon>
            <span>导入账号</span>
          </div>
          <div class="import-dialog-sub">通过 Cookie 字符串快速绑定已有平台账号</div>
        </div>
      </template>

      <!-- 输入阶段：左右分栏（左选平台 / 右输入 cookie） -->
      <template v-if="!importStarted">
        <div class="import-form-split">
          <!-- 左：平台扁平卡片列表 -->
          <div class="split-left">
            <div class="split-section-label">
              <span class="dot">●</span>
              <span>选择平台</span>
            </div>
            <el-input
              v-model="platformSearch"
              class="platform-search"
              placeholder="搜索平台..."
              :prefix-icon="Search"
              clearable
              size="small"
            />
            <div class="platform-list">
              <div
                v-for="p in filteredImportPlatforms"
                :key="p.id"
                :class="['platform-card-flat', { 'is-selected': importForm.platformId === p.id }]"
                @click="importForm.platformId = p.id"
              >
                <div class="card-logo-wrap">
                  <img
                    v-if="getPlatformLogo(p.name)"
                    :src="getPlatformLogo(p.name)"
                    :alt="p.name"
                    class="card-logo"
                  />
                  <span v-else class="card-letter" :style="{ color: getPlatformColor(p.name) }">
                    {{ p.letter }}
                  </span>
                </div>
                <div class="card-text">
                  <div class="card-name">{{ p.name }}</div>
                </div>
                <el-icon v-if="importForm.platformId === p.id" class="card-check">
                  <Select />
                </el-icon>
              </div>
              <div v-if="!filteredImportPlatforms.length" class="empty-platform">
                {{ importSupportedPlatforms.length ? '未匹配到平台' : '暂无支持导入的平台' }}
              </div>
            </div>
          </div>

          <!-- 右：cookie 输入 -->
          <div class="split-right">
            <div class="split-section-label">
              <span class="dot">●</span>
              <span>Cookie 字符串</span>
            </div>
            <el-input
              v-model="importForm.cookieStr"
              type="textarea"
              resize="none"
              class="import-textarea"
              placeholder="k1=v1; k2=v2; k3=v3 ..."
            />
            <div class="cookie-tip">
              <el-icon><InfoFilled /></el-icon>
              <span>从浏览器 DevTools → Network → 任意请求 → Request Headers → Cookie 复制整段</span>
            </div>
          </div>
        </div>
      </template>

      <!-- 进度阶段：自绘 4 步进度条 -->
      <template v-else>
        <div class="import-progress">
          <div class="import-progress-header">
            <div class="platform-pill" v-if="currentImportPlatform">
              <span class="platform-letter" :style="{ background: getPlatformColor(currentImportPlatform.name) }">
                {{ currentImportPlatform.letter }}
              </span>
              <span class="platform-name">{{ currentImportPlatform.name }}</span>
            </div>
          </div>

          <!-- 顶部进度条 (n/4) -->
          <div class="progress-bar-wrap">
            <div class="progress-bar">
              <div
                class="progress-bar-fill"
                :class="{ 'is-error': importFailed }"
                :style="{ width: progressPercent + '%' }"
              ></div>
            </div>
            <div class="progress-bar-text">
              {{ importFailed ? '已中断' : `${importActiveStep}/${importSteps.length}` }}
            </div>
          </div>

          <!-- 步骤列表 -->
          <ul class="step-list">
            <li
              v-for="(s, idx) in importSteps"
              :key="idx"
              :class="['step-item', `is-${s.status}`]"
            >
              <div class="step-indicator">
                <el-icon v-if="s.status === 'finish'" class="step-icon finish"><CircleCheckFilled /></el-icon>
                <el-icon v-else-if="s.status === 'error'" class="step-icon error"><CircleCloseFilled /></el-icon>
                <el-icon v-else-if="s.status === 'process'" class="step-icon process is-loading"><Loading /></el-icon>
                <span v-else class="step-num">{{ idx + 1 }}</span>
              </div>
              <div class="step-content">
                <div class="step-title">{{ s.title }}</div>
                <div class="step-description" :class="{ 'is-error': s.status === 'error' }">
                  {{ s.description || '等待中...' }}
                </div>
              </div>
            </li>
          </ul>

          <!-- 完成态：账号预览卡片 -->
          <transition name="fade-up">
            <div v-if="importDone && importResult" class="result-card">
              <img
                v-if="importResult.avatar"
                :src="importResult.avatar"
                class="result-avatar"
                @error="importResult.avatar = ''"
              />
              <div v-else class="result-avatar-fallback">
                {{ (importResult.userName || '?').charAt(0) }}
              </div>
              <div class="result-info">
                <div class="result-name">{{ importResult.userName || '未识别昵称' }}</div>
                <div class="result-meta">已成功导入为账号 #{{ importResult.accountId }}</div>
              </div>
            </div>
          </transition>
        </div>
      </template>

      <template #footer>
        <template v-if="!importStarted">
          <el-button @click="closeImportDialog" class="footer-btn">取消</el-button>
          <el-button
            type="primary"
            :loading="importStarting"
            :disabled="!importForm.platformId || !importForm.cookieStr.trim()"
            class="footer-btn-primary"
            @click="submitImport"
          >
            <el-icon v-if="!importStarting"><Position /></el-icon>
            <span>开始导入</span>
          </el-button>
        </template>
        <template v-else>
          <el-button
            :disabled="!importDone"
            :type="importFailed ? 'danger' : 'primary'"
            class="footer-btn-primary"
            @click="closeImportDialog"
          >
            {{ importFailed ? '关闭' : (importDone ? '完成' : '处理中...') }}
          </el-button>
        </template>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { Ellipsis } from '@lucide/vue'
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick, h } from 'vue'
import { Refresh, Loading, Link, Plus, Edit, Delete, Check, Folder, Key, CollectionTag, Close, Upload, SuccessFilled, CircleCheckFilled, CircleCloseFilled, Position, InfoFilled, Select, Search, Clock } from '@/icons'
import { CircleCheck, CircleAlert } from '@lucide/vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { accountApi } from '@/api/account'
import { useAccountStore } from '@/stores/account'
import { useAppStore } from '@/stores/app'
import { http } from '@/utils/request'
import { platformList, platformNameToId, platformNameToKey, platformCssMap, getPlatformByName } from '@/config/platforms'
import { getDefaultAvatar, proxyAvatar } from '@/utils/avatar'
import LoginDialog from '@/components/LoginDialog.vue'
import TagPopover from '@/components/TagPopover.vue'
import PrePublishCheckDialog from '@/components/PrePublishCheckDialog.vue'
import BatchTagDialog from '@/components/BatchTagDialog.vue'

const accountStore = useAccountStore()
const appStore = useAppStore()

/** 平台是否已被加入黑名单（account.platform 是中文名,需先转为 key） */
const isAccountDisabled = (account) => {
  const key = platformNameToKey[account.platform]
  return !!(key && appStore.isPlatformDisabled(key))
}

const activeTagId = ref(null)
const tagPopoverVisible = ref(false)
const tagPopoverAccountId = ref(null)

// 哪些账号的标签溢出(决定是否跑马灯):key=accountId
const tagOverflowMap = ref({})

const tagFilterOptions = computed(() => accountStore.allTags)

function openTagPopover(accountId) {
  tagPopoverAccountId.value = accountId
  tagPopoverVisible.value = true
}

// 检测每张卡片标签行是否溢出,溢出时启用跑马灯
function checkTagOverflow() {
  nextTick(() => {
    const rows = document.querySelectorAll('.account-tags-viewport')
    const next = {}
    rows.forEach(viewport => {
      const track = viewport.querySelector('.account-tags-track')
      const card = viewport.closest('.account-card')
      const id = Number(card?.dataset?.accountId)
      if (id && track) {
        next[id] = track.scrollWidth > viewport.clientWidth + 1
      }
    })
    tagOverflowMap.value = next
  })
}

watch(() => accountStore.accounts, () => {
  checkTagOverflow()
}, { deep: true })

let tagResizeObserver = null

onMounted(() => {
  fetchAccountsQuick()
  accountStore.loadTags()
  nextTick(() => {
    checkTagOverflow()
    tagResizeObserver = new ResizeObserver(() => checkTagOverflow())
    document.querySelectorAll('.account-tags-viewport').forEach(el => tagResizeObserver.observe(el))
  })
})

onBeforeUnmount(() => {
  tagResizeObserver?.disconnect()
  if (importEventSource) {
    importEventSource.close()
    importEventSource = null
  }
})

async function onTagChanged() {
  await fetchAccountsQuick()
}

async function handleRemoveAccountTag(account, tag) {
  const remaining = (account.tags || []).filter(t => t.id !== tag.id).map(t => t.id)
  try {
    const res = await accountApi.setAccountTags(account.id, remaining)
    if (res.code === 200) {
      await fetchAccountsQuick()
      ElMessage.success(`已从「${account.name}」移除标签「${tag.name}」`)
    } else {
      ElMessage.error(res.msg || '移除失败')
    }
  } catch (e) {
    console.error('移除标签失败:', e)
    ElMessage.error('移除标签失败')
  }
}

const activeTab = ref('all')
const searchKeyword = ref('')
const statusFilter = ref('all')
const sortOrder = ref('default')
const statusOptions = computed(() => [
  { value: 'all', label: '全部账号', tone: '', count: accountStore.accounts.length },
  { value: '正常', label: '正常', tone: 'healthy', count: accountStore.accounts.filter(a => a.status === '正常').length },
  { value: '异常', label: '异常', tone: 'unhealthy', count: accountStore.accounts.filter(a => a.status === '异常').length },
  { value: '验证中', label: '待验证', tone: 'pending', count: accountStore.accounts.filter(a => a.status === '验证中').length },
])
const hasActiveFilters = computed(() => activeTab.value !== 'all' || statusFilter.value !== 'all' || searchKeyword.value || activeTagId.value || sortOrder.value !== 'default')
const resetFilters = () => {
  activeTab.value = 'all'
  statusFilter.value = 'all'
  searchKeyword.value = ''
  activeTagId.value = null
  sortOrder.value = 'default'
}
const currentPage = ref(1)
const pageSize = ref(12)

const filterOptions = computed(() => {
  const counts = {}
  accountStore.accounts.forEach(a => {
    counts[a.platform] = (counts[a.platform] || 0) + 1
  })
  return [
    { label: '全部', value: 'all', count: accountStore.accounts.length, abnormal: accountStore.accounts.filter(a => a.status === '异常').length },
    ...platformList.map(p => ({ label: p.name, value: p.name, count: counts[p.name] || 0, abnormal: accountStore.accounts.filter(a => a.platform === p.name && a.status === '异常').length }))
  ].filter(opt => opt.value === 'all' || (opt.count && opt.count > 0))
})

const fetchAccountsQuick = async () => {
  try {
    const res = await accountApi.getAccounts()
    if (res.code === 200 && res.data) {
      accountStore.setAccounts(res.data)
    }
  } catch (error) {
    console.error('快速获取账号数据失败:', error)
  }
}

// 模板里用 ref 拿到 PrePublishCheckDialog 组件实例
const prePublishCheckRef = ref(null)
const prePublishCheckVisible = ref(false)

const fetchAccounts = async () => {
  if (appStore.isAccountRefreshing) return
  if (!accountStore.accounts.length) {
    ElMessage.warning('暂无账号可检查')
    return
  }
  appStore.setAccountRefreshing(true)
  // 复用发布前检查的 4 阶段进度弹窗（与发布流程交互一致）:
  // 1) checking → 进度条 + 卡片实时状态
  // 2) all-valid → 全部正常，1.2s 后自动关闭
  // 3) fixing   → 失效账号自动打开 SSE 登录
  // 4) done     → 全部修复完成，1.2s 后自动关闭
  try {
    const allValid = await prePublishCheckRef.value.open(accountStore.accounts)
    // dialog 内部已逐张更新 accountStore；这里再拉一次最新状态保证 UI 同步
    await fetchAccountsQuick()
    if (allValid && appStore.isFirstTimeAccountManagement) {
      appStore.setAccountManagementVisited()
    }
  } catch (error) {
    console.error('批量检查失败:', error)
    ElMessage.error('批量检查失败')
  } finally {
    appStore.setAccountRefreshing(false)
  }
}

const getPlatformClass = (platform) => {
  return platformCssMap[platform] || ''
}

const getPlatformColor = (platform) => {
  const p = getPlatformByName(platform)
  return p?.color || '#2563eb'
}

const getPlatformLogo = (platform) => {
  const p = getPlatformByName(platform)
  return p?.logo || null
}

const getPlatformLetter = (platform) => {
  const p = getPlatformByName(platform)
  return p?.letter || platform?.charAt(0) || '?'
}

const getStatusClass = (status) => {
  if (status === '验证中') return 'pending'
  if (status === '正常') return 'normal'
  return 'error'
}

const isStatusClickable = (status) => status === '异常'

const getStatusTagType = (status) => {
  if (status === '验证中') return 'info'
  if (status === '正常') return 'success'
  return 'danger'
}

const handleStatusClick = (row) => {
  if (isStatusClickable(row.status)) handleReLogin(row)
}

const filteredAccounts = computed(() => {
  let accounts = accountStore.accounts
  if (activeTab.value !== 'all') {
    accounts = accounts.filter(a => a.platform === activeTab.value)
  }
  if (activeTagId.value) {
    accounts = accounts.filter(a => a.tags?.some(t => t.id === activeTagId.value))
  }
  if (statusFilter.value !== 'all') accounts = accounts.filter(a => a.status === statusFilter.value)
  if (searchKeyword.value) {
    const keyword = searchKeyword.value.toLowerCase()
    accounts = accounts.filter(a => [a.name, a.platformAccountId].some(value => String(value || '').toLowerCase().includes(keyword)))
  }
  if (sortOrder.value === 'name') return [...accounts].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'))
  if (sortOrder.value === 'status') {
    const priority = { '异常': 0, '验证中': 1, '正常': 2 }
    return [...accounts].sort((a, b) => (priority[a.status] ?? 3) - (priority[b.status] ?? 3))
  }
  return accounts
})

const paginatedAccounts = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return filteredAccounts.value.slice(start, end)
})

watch([activeTab, searchKeyword], () => {
  currentPage.value = 1
})

const dialogVisible = ref(false)
const dialogType = ref('add')
const accountFormRef = ref(null)

const accountForm = reactive({ id: null, name: '', platform: '', status: '正常' })

const rules = {
  platform: [{ required: true, message: '请选择平台', trigger: 'change' }]
}

const checkingIds = ref(new Set())

// LoginDialog 弹窗控制
const loginDialogVisible = ref(false)
const loginMode = ref('add')        // 'add' | 'relogin'
const reloginAccount = ref(null)

// ── 导入账号（cookie 字符串）弹窗控制 ──────────────────────────
const importDialogVisible = ref(false)
const importSupportedPlatforms = ref([])  // [{id, key, name, letter}, ...]
// 平台搜索关键词（导入弹窗左侧）
const platformSearch = ref('')
const filteredImportPlatforms = computed(() => {
  const kw = platformSearch.value.trim().toLowerCase()
  if (!kw) return importSupportedPlatforms.value
  return importSupportedPlatforms.value.filter(p =>
    p.name.toLowerCase().includes(kw) ||
    (p.key || '').toLowerCase().includes(kw)
  )
})
const importForm = reactive({
  platformId: null,
  cookieStr: '',
})
const importStarted = ref(false)
const importStarting = ref(false)
const importActiveStep = ref(0)   // 当前进行到的 step (0-based)
const importDone = ref(false)      // 全部完成 / 失败时为 true，允许关闭
const importFailed = ref(false)    // 失败态：进度条标红，关闭按钮变 danger
const importResult = ref(null)     // { accountId, userName, avatar } 完成态展示
// EventSource 是非响应式对象，用普通 let 持有；放在 ref 里会被 Vue proxy 包一层
// 导致 close() 等行为不可靠。仿 LoginDialog.vue 的 eventSources Map 写法。
let importEventSource = null

// 顶部进度条百分比 (0/25/50/75/100)
const progressPercent = computed(() => {
  if (importFailed.value) return 100
  const done = importSteps.value.filter(s => s.status === 'finish').length
  return Math.round((done / importSteps.value.length) * 100)
})

// 当前正在导入的平台（用于头部 pill 展示）
const currentImportPlatform = computed(() => {
  if (!importForm.platformId) return null
  return importSupportedPlatforms.value.find(p => p.id === importForm.platformId) || null
})

// 4 步进度，每项 { title, description, status: 'wait'|'process'|'finish'|'error' }
const importSteps = ref([
  { title: '解析 cookie 字符串', description: '等待中...', status: 'wait' },
  { title: '生成 cookie 文件',   description: '等待中...', status: 'wait' },
  { title: '同步用户资料',        description: '等待中...', status: 'wait' },
  { title: '导入完成',            description: '等待中...', status: 'wait' },
])

const resetImportDialog = () => {
  importStarted.value = false
  importStarting.value = false
  importActiveStep.value = 0
  importDone.value = false
  importFailed.value = false
  importResult.value = null
  importForm.platformId = null
  importForm.cookieStr = ''
  platformSearch.value = ''
  importSteps.value = [
    { title: '解析 cookie 字符串', description: '等待中...', status: 'wait' },
    { title: '生成 cookie 文件',   description: '等待中...', status: 'wait' },
    { title: '同步用户资料',        description: '等待中...', status: 'wait' },
    { title: '导入完成',            description: '等待中...', status: 'wait' },
  ]
  if (importEventSource) {
    importEventSource.close()
    importEventSource = null
  }
}

const handleImportAccount = async () => {
  resetImportDialog()
  importDialogVisible.value = true
  try {
    const res = await accountApi.getImportSupportedPlatforms()
    if (res.code === 200 && res.data) {
      importSupportedPlatforms.value = res.data
    }
  } catch (e) {
    ElMessage.error('获取支持导入的平台列表失败')
  }
}

const closeImportDialog = () => {
  if (importEventSource) {
    importEventSource.close()
    importEventSource = null
  }
  importDialogVisible.value = false
  // 给 el-dialog 关闭动画留 200ms 再清状态
  setTimeout(() => resetImportDialog(), 200)
}

const submitImport = async () => {
  if (!importForm.platformId || !importForm.cookieStr.trim()) {
    ElMessage.warning('请选择平台并粘贴 cookie 字符串')
    return
  }
  importStarting.value = true
  importStarted.value = true

  // 1. 启动任务
  let taskId
  try {
    const res = await accountApi.startImportAccount({
      type: importForm.platformId,
      cookie_str: importForm.cookieStr.trim(),
    })
    if (res.code !== 200 || !res.data || !res.data.task_id) {
      throw new Error(res.msg || '启动导入任务失败')
    }
    taskId = res.data.task_id
  } catch (e) {
    importStarting.value = false
    importSteps.value[0].status = 'error'
    importSteps.value[0].description = e.message || String(e)
    importDone.value = true
    importFailed.value = true
    return
  }
  importStarting.value = false

  // 2. SSE 监听进度
  const es = new EventSource(`/importAccount/stream?task_id=${taskId}`)
  importEventSource = es

  es.onmessage = (event) => {
    let payload
    try {
      payload = JSON.parse(event.data)
    } catch (_) {
      return
    }
    const step = Number(payload.step || 0)  // 1..4，error 时可能为 0

    if (payload.status === 'error') {
      // 标红当前 step（如果 step 缺失或越界，标红最后一个）
      const idx = step >= 1 && step <= 4 ? step - 1 : Math.max(0, importActiveStep.value)
      importSteps.value[idx].status = 'error'
      importSteps.value[idx].description = payload.msg || '未知错误'
      importDone.value = true
      importFailed.value = true
      es.close()
      importEventSource = null
      ElMessage.error(`导入失败: ${payload.msg || ''}`)
      return
    }

    if (payload.status === 'done') {
      importActiveStep.value = 4
      for (let i = 0; i < 4; i++) {
        importSteps.value[i].status = 'finish'
        importSteps.value[i].description = importSteps.value[i].description || '完成'
      }
      importSteps.value[3].description = '已完成'
      importResult.value = {
        accountId: payload.account_id,
        userName: payload.userName,
        avatar: payload.avatar,
      }
      importDone.value = true
      importFailed.value = false
      es.close()
      importEventSource = null
      ElMessage.success('导入成功')
      // 刷新账号列表
      fetchAccountsQuick()
      return
    }

    if (payload.status === 'running' && step >= 1 && step <= 4) {
      const idx = step - 1
      importActiveStep.value = idx
      importSteps.value[idx].status = 'process'
      importSteps.value[idx].description = payload.msg || '处理中...'
      // 已完成的前置步骤保持 finish
      for (let i = 0; i < idx; i++) {
        if (importSteps.value[i].status === 'process') {
          importSteps.value[i].status = 'finish'
        }
      }
    }
  }

  es.onerror = () => {
    // EventSource 出错时通常意味着后端已断开连接（task 已结束）。
    // 如果 importDone 还没置 true，说明后端异常断开，标红最后活跃 step。
    if (!importDone.value) {
      const idx = importActiveStep.value
      importSteps.value[idx].status = 'error'
      importSteps.value[idx].description = '连接中断，请稍后重试'
      importDone.value = true
      ElMessage.error('导入连接中断')
    }
    es.close()
    importEventSource = null
  }
}

// ────────────────────────────────────────────────────────────

const handleCheckAccount = async (row) => {
  checkingIds.value.add(row.id)
  try {
    const res = await http.get('/checkAccount', { id: row.id })
    if (res.code === 200 && res.data) {
      const { valid, status } = res.data
      accountStore.updateAccount(row.id, { ...row, status: valid ? '正常' : '异常' })
      ElMessage({ type: valid ? 'success' : 'warning', message: res.msg })
    } else {
      ElMessage.error(res.msg || '检查失败')
    }
  } catch (e) {
    ElMessage.error('检查请求失败')
  } finally {
    checkingIds.value.delete(row.id)
  }
}

const handleAddAccount = () => {
  loginMode.value = 'add'
  reloginAccount.value = null
  loginDialogVisible.value = true
}

const handleEdit = (row) => {
  dialogType.value = 'edit'
  Object.assign(accountForm, { id: row.id, name: row.name, platform: row.platform, status: row.status })
  dialogVisible.value = true
}

const handleDelete = (row) => {
  ElMessageBox.confirm(`确定要删除账号 ${row.name} 吗？`, '警告', {
    confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning',
  }).then(async () => {
    try {
      const response = await accountApi.deleteAccount(row.id)
      if (response.code === 200) {
        accountStore.deleteAccount(row.id)
        ElMessage({ type: 'success', message: '删除成功' })
      } else {
        ElMessage.error(response.msg || '删除失败')
      }
    } catch (error) {
      console.error('删除账号失败:', error)
      ElMessage.error('删除账号失败')
    }
  }).catch(() => {})
}

const handleDownloadCookie = (row) => {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5409'
  const downloadUrl = `${baseUrl}/downloadCookie?filePath=${encodeURIComponent(row.filePath)}`
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = `${row.name}_cookie.json`
  link.target = '_blank'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

const handleUploadCookie = (row) => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json'
  input.style.display = 'none'
  document.body.appendChild(input)

  input.onchange = async (event) => {
    const file = event.target.files[0]
    if (!file) return
    if (!file.name.endsWith('.json')) {
      ElMessage.error('请选择JSON格式的Cookie文件')
      document.body.removeChild(input)
      return
    }
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('id', row.id)
      formData.append('platform', row.platform)
      await http.upload('/uploadCookie', formData)
      ElMessage.success('Cookie文件上传成功')
      fetchAccounts()
    } catch (error) {
      ElMessage.error('Cookie文件上传失败')
    } finally {
      document.body.removeChild(input)
    }
  }
  input.click()
}

const handleReLogin = (row) => {
  if (isAccountDisabled(row)) return
  loginMode.value = 'relogin'
  reloginAccount.value = row
  loginDialogVisible.value = true
}

const syncingIds = reactive(new Set())

const handleSyncProfile = async (row) => {
    if (syncingIds.has(row.id)) return
    syncingIds.add(row.id)
    try {
      const res = await accountStore.syncAccount(row.id)
      if (res && !res.busy) ElMessage.success(res.cached ? '已是最近同步的数据' : '资料同步完成')

    } catch (error) {
      console.error('同步资料失败:', error)
      ElMessage.error('同步资料失败')
    } finally {
      syncingIds.delete(row.id)
    }
  }

// 账号运营数据(粉丝/获赞/关注)是否需要展示:任一 > 0 才显示
const hasStats = (account) => {
  const f = Number(account.fans) || 0
  const l = Number(account.likes) || 0
  const fo = Number(account.follows) || 0
  return f > 0 || l > 0 || fo > 0
}

// 数值格式化:10000 → 1.0w, 12345 → 1.2w, 100000000 → 1.0亿
const formatStat = (value) => {
  const n = Number(value) || 0
  if (n < 1000) return String(n)
  if (n < 10000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + 'k'
  if (n < 100000000) {
    const v = n / 10000
    return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + 'w'
  }
  const v = n / 100000000
  return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + '亿'
}

// 账号 stats 排序:按 SORT 升序(SORT 缺失时排到最后)
const sortStats = (stats) => {
  if (!Array.isArray(stats)) return []
  return [...stats].sort((a, b) => (Number(a?.SORT) || 999) - (Number(b?.SORT) || 999))
}

// 卡片显示的 stats:按 SORT 排序后取前 N 项(N 由平台决定)
// 大多数平台 stats 总数 ≤ 4,正常展示;超过 4 项的平台只展示前 3 项(剩余进悬浮窗)
// 注意 key 用 platform name(中文),与 store 解包后的 account.platform 一致
const VISIBLE_COUNTS = {
  'B站': 3,       // 8 项 stats:粉丝 + 点赞 + 收藏 + 更多占位
  '百家号': 3,    // 6 项 stats:粉丝 + 播放量 + 搜索量 + 更多占位
  '腾讯视频': 3,  // 8 项 stats:粉丝 + 总点赞 + 总评论 + 更多占位
  '知乎': 3,      // 9 项 stats:粉丝 + 赞同 + 阅读 + 更多占位
  'CSDN': 3,      // 4 项 stats:粉丝 + 总阅读 + 收藏 + 更多占位
}
const getVisibleCount = (account) => {
  return VISIBLE_COUNTS[account?.platform] ?? 4
}

const getVisibleStats = (account) => {
  return sortStats(account?.stats).slice(0, getVisibleCount(account))
}

// "更多"占位需要显示时,展示该账号的**全部** stats(不是剩余),
// 鼠标悬停时能看到完整运营数据
const getExtraStats = (account) => {
  return sortStats(account?.stats)
}

// "更多"块 hover 时,动态调整浮窗水平位置,避免最右侧卡片溢出视口触发横向滚动条
// 浮窗本身用 left:50% + transform:translateX(-50%) 居中,JS 在 hover 时根据
// 浮窗实际位置算出溢出量,通过 --stats-popover-offset CSS 变量微调 translateX
const handleStatsHover = (event) => {
  const trigger = event.currentTarget
  if (!trigger) return
  const popover = trigger.querySelector('.stats-more-popover')
  if (!popover) return

  // 触发块的视口位置
  const triggerRect = trigger.getBoundingClientRect()
  // 浮窗的预期尺寸(先用临时显示拿真实尺寸,或者用默认 min-width 220)
  const popoverWidth = popover.offsetWidth || 220
  // 浮窗居中时左边缘 = 触发块中心 - 浮窗宽度/2
  const centeredLeft = triggerRect.left + triggerRect.width / 2 - popoverWidth / 2
  // 浮窗居中时右边缘
  const centeredRight = centeredLeft + popoverWidth
  // 视口宽度
  const vw = window.innerWidth
  // 安全边距(避免贴边)
  const margin = 8

  let offsetPx = 0
  if (centeredRight > vw - margin) {
    // 右边溢出 → 往左推
    offsetPx = centeredRight - (vw - margin)
  } else if (centeredLeft < margin) {
    // 左边溢出 → 往右推
    offsetPx = -(margin - centeredLeft)
  }
  trigger.style.setProperty('--stats-popover-offset', `${-offsetPx}px`)
}

// ICON 字符串 -> 渲染组件(SVG),通过 h() 创建组件实例(避免每个 ICON 写一个 .vue 文件)
// SVG 风格保持与项目现有统计图标一致(Feather/Lucide 风格,14px stroke)
const ICON_PATHS = {
  user:   '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
  like:   '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>',
  follow: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line>',
  play:   '<polygon points="5 3 19 12 5 21 5 3"></polygon>',
  video:  '<polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>',
  star:   '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
  coin:   '<circle cx="12" cy="12" r="10"></circle><path d="M9.5 9a2.5 2.5 0 1 1 5 0c0 1.5-2.5 2-2.5 3.5"></path><line x1="12" y1="17" x2="12" y2="17.01"></line>',
  chat:   '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
  share:  '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>',
  edit:   '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
}

// 缓存 h() 组件(避免每次 render 重新创建)
const _iconCache = {}
const getIconComponent = (iconKey) => {
  const key = iconKey || 'user'
  if (_iconCache[key]) return _iconCache[key]
  const inner = ICON_PATHS[key] || ICON_PATHS.user
  const comp = {
    name: `StatIcon-${key}`,
    render() {
      return h('svg', {
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        innerHTML: inner,
      })
    },
  }
  _iconCache[key] = comp
  return comp
}

// getDefaultAvatar / proxyAvatar 已抽到 @/utils/avatar

const handleOpenCreatorCenter = async (row) => {
  try {
    const res = await http.post('/openCreatorCenter', { id: row.id })
    if (res.code === 200) {
      ElMessage.success('正在打开创作中心...')
    } else {
      ElMessage.error(res.msg || '打开失败')
    }
  } catch (error) {
    console.error('打开创作中心失败:', error)
    ElMessage.error('打开创作中心失败')
  }
}

// LoginDialog 回调:登录成功后刷新账号列表(后端 sync_profile 已写库)
const onLoginSuccess = ({ platform, accountId }) => {
  fetchAccountsQuick()
}

const onLoginFail = ({ platform, errMsg }) => {
  console.warn(`登录失败 [${platform}]:`, errMsg)
}

// 批量设置标签
const batchTagDialogVisible = ref(false)
const onBatchTagDone = async () => {
  await accountStore.loadTags()
  await fetchAccountsQuick()
}

const submitAccountForm = () => {
  accountFormRef.value.validate(async (valid) => {
    if (valid) {
      try {
        const type = platformNameToId[accountForm.platform] || 1
        const res = await accountApi.updateAccount({ id: accountForm.id, type, userName: accountForm.name })
        if (res.code === 200) {
          accountStore.updateAccount(accountForm.id, { id: accountForm.id, name: accountForm.name, platform: accountForm.platform, status: accountForm.status })
          ElMessage.success('更新成功')
          dialogVisible.value = false
          fetchAccountsQuick()
        } else {
          ElMessage.error(res.msg || '更新账号失败')
        }
      } catch (error) {
        console.error('更新账号失败:', error)
        ElMessage.error('更新账号失败')
      }
    }
  })
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables.scss' as *;

.account-management {
  padding: 24px;
  width: 100%;
  max-width: none;
  margin: 0;
  box-sizing: border-box;

  .page-header {
    margin-bottom: 24px;

    .header-content {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .header-actions {
      display: flex;
      gap: 12px;
      flex-shrink: 0;
    }

    h1 {
      font-size: 28px;
      font-weight: 700;
      color: $text-primary;
      margin: 0;
      letter-spacing: -0.5px;
      color: var(--text-primary);
    }

    .page-subtitle {
      margin: 8px 0 0;
      font-size: 14px;
      color: $text-muted;
      font-weight: 600;
    }

    .add-btn {
      background: $brand-fill;
      border: none;
      padding: 10px 20px;
      font-weight: 600;
      border-radius: 10px;
      box-shadow: none;
      transition: all $transition-base;

      &:hover {
        transform: translateY(-2px);
        box-shadow: none;
      }
    }

    /* 导入账号：次级按钮风格，不抢主按钮的视觉权重 */
    .add-btn.import-btn {
      background: rgba($overlay-rgb, 0.06);
      border: 1px solid rgba($overlay-rgb, 0.18);
      box-shadow: none;
      color: $text-primary;

      &:hover {
        background: rgba($overlay-rgb, 0.12);
        border-color: rgba($overlay-rgb, 0.3);
        transform: translateY(-1px);
        box-shadow: 0 4px 15px rgba(0, 0, 0, 0.2);
      }
    }
  }

  // Platform tabs
  .platform-tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    .tab-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: $bg-surface;
      border: 1px solid $border;
      border-radius: 10px;
      color: $text-secondary;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all $transition-base;

      &:hover {
        background: rgba($brand-start, 0.1);
        border-color: rgba($brand-start, 0.3);
        color: $text-primary;
      }

      &.active {
        background: rgba($brand-start, 0.15);
        border-color: $brand-start;
        color: $brand-start;
        font-weight: 600;
        box-shadow: none;
      }

      .tab-count {
        background: rgba($overlay-rgb, 0.1);
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 12px;
      }

      &.active .tab-count {
        background: rgba($overlay-rgb, 0.2);
      }
    }
  }

  // Search bar
  .search-bar {
    display: flex;
    gap: 12px;
    margin-bottom: 24px;
    align-items: center;

    .search-input {
      flex: 1;
      max-width: 320px;

      :deep(.el-input__wrapper) {
        background: $bg-surface;
        border: 1px solid $border;
        border-radius: 10px;
        box-shadow: none;
        padding: 4px 16px;

        &:hover, &.is-focus {
          border-color: rgba($brand-start, 0.5);
          box-shadow: none;
        }
      }
    }

    .refresh-btn, .check-all-btn, .batch-tag-btn {
      background: $bg-surface;
      border: 1px solid $border;
      border-radius: 10px;
      color: $text-secondary;
      padding: 8px 16px;
      transition: all $transition-base;

      &:hover {
        background: rgba($brand-start, 0.1);
        border-color: rgba($brand-start, 0.3);
        color: $text-primary;
      }
    }
  }

  .tag-filter-bar {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
    flex-wrap: wrap;

    .tag-filter-item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      background: $bg-surface;
      border: 1px solid $border;
      border-radius: 8px;
      font-size: 13px;
      color: $text-secondary;
      cursor: pointer;
      transition: all $transition-base;

      &:hover { background: rgba($brand-start, 0.1); }
      &.active {
        background: rgba($brand-start, 0.15);
        border-color: $brand-start;
        color: $brand-start;
      }

      .tag-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
      }
    }
  }

  // Account grid
  .account-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
    gap: 20px;
    margin-bottom: 24px;
    padding-bottom: 20px;
    overflow-y: visible;

    &::-webkit-scrollbar {
      width: 6px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb {
      background: $border;
      border-radius: 3px;
    }
  }

  // Account card
  .account-card {
    background: $bg-elevated;
    border: 1px solid $border;
    border-radius: 16px;
    padding: 20px;
    transition: all $transition-base;
    position: relative;
    // 注意:不能用 overflow: hidden,否则账号卡片"更多"悬浮浮窗(绝对定位、向上超出
    // 卡片边界)会被裁切。卡片内元素均在 padding 内,圆角由 border-radius 自然形成。

    &::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: #f7f9fc;
      border-radius: 16px 16px 0 0;
      opacity: 0;
      transition: opacity $transition-base;
    }

    &:hover {
      transform: translateY(-4px);
      border-color: rgba($brand-start, 0.4);
      box-shadow: none;

      &::before {
        opacity: 1;
      }
    }

    // Platform-specific accent colors

    .card-body {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;

      .user-avatar {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        object-fit: cover;
        border: 2px solid $border;
        flex-shrink: 0;
      }

      .user-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;

        .user-name {
          font-size: 16px;
          font-weight: 600;
          color: $text-primary;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .platform-row {
          display: flex;
          align-items: center;
          gap: 10px;

          .platform-name {
            font-size: 13px;
            color: $text-muted;
          }

          .disabled-tag {
            margin-left: 4px;
            border-style: dashed;
          }

          .status-badge {
            display: flex;
            align-items: center;
            gap: 5px;
            font-size: 11px;
            font-weight: 600;
            padding: 2px 8px;
            border-radius: 12px;

            .status-dot {
              width: 5px;
              height: 5px;
              border-radius: 50%;
            }

            &.normal {
              background: rgba($success-color, 0.15);
              color: $success-color;
              .status-dot { background: $success-color; }
            }

            &.pending {
              background: rgba($info-color, 0.15);
              color: $info-color;
              .status-dot { background: $info-color; animation: pulse 1.5s infinite; }
            }

            &.error {
              background: rgba($danger-color, 0.15);
              color: $danger-color;
              .status-dot { background: $danger-color; }
            }
          }
        }
      }

      .platform-logo {
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        .platform-icon {
          width: 40px;
          height: 40px;
          object-fit: contain;
        }

        .platform-letter {
          font-size: 20px;
          font-weight: 700;
        }
      }
    }

    // 标签行(独立一行,溢出跑马灯)
    .account-tags-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
      margin-bottom: 12px;
      min-height: 22px;
    }

    // 账号运营数据行(stats JSON):动态渲染统计块
    .account-stats-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
      gap: 8px;
      margin-top: 8px;
      margin-bottom: 8px;
      // 固定最小高度,让"已同步"(3 块 stat-block) 和"未同步"
      // (1 块 stat-block-empty) 两种情况下卡片下半部分布局一致
      min-height: 64px;

      // 存量未同步数据的占位块(跨满整行,提示用户点同步)
      .stat-block-empty {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 10px 12px;
        border-radius: $radius-sm;
        border: 1px dashed $border-light;
        background: rgba($overlay-rgb, 0.03);
        color: $text-muted;
        font-size: 12px;

        .empty-icon {
          font-size: 14px;
          opacity: 0.7;
        }

        .empty-text {
          font-size: 12px;
        }
      }

      .stat-block {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 7px 4px 6px;
        border-radius: $radius-sm;
        border: 1px solid transparent;
        transition: all $transition-fast;
        min-width: 0;
        // 固定 stat-block 高度,与 .stat-block-empty 保持一致,
        // 这样无论"已同步"还是"未同步"账号,卡片下半部分
        // (stats-row + tags-row + actions-row) 高度都一致
        min-height: 64px;

        .stat-icon-wrap {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 3px;

          svg {
            width: 12px;
            height: 12px;
          }
        }

        .stat-value {
          font-size: 16px;
          font-weight: 700;
          color: $text-primary;
          font-variant-numeric: tabular-nums;
          line-height: 1.15;
          white-space: nowrap;
        }

        .stat-label {
          font-size: 11px;
          color: $text-muted;
          margin-top: 1px;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        // 按 ICON 字符串动态配色(stats JSON 里的 ICON 字段值)
        &.stat-block-user {
          background: rgba($brand-start, 0.15);
          border-color: rgba($brand-start, 0.35);
          .stat-icon-wrap { background: $brand-start; color: #fff; }
        }
        &.stat-block-like {
          background: rgba($accent-rose, 0.15);
          border-color: rgba($accent-rose, 0.35);
          .stat-icon-wrap { background: $accent-rose; color: #fff; }
        }
        &.stat-block-follow {
          background: rgba($accent-cyan, 0.15);
          border-color: rgba($accent-cyan, 0.35);
          .stat-icon-wrap { background: $accent-cyan; color: #fff; }
        }
        &.stat-block-play,
        &.stat-block-video {
          background: rgba($info-color, 0.15);
          border-color: rgba($info-color, 0.35);
          .stat-icon-wrap { background: $info-color; color: #fff; }
        }
        &.stat-block-star {
          background: rgba($accent-amber, 0.15);
          border-color: rgba($accent-amber, 0.35);
          .stat-icon-wrap { background: $accent-amber; color: #fff; }
        }
        &.stat-block-coin {
          background: rgba(#eab308, 0.18);
          border-color: rgba(#eab308, 0.4);
          .stat-icon-wrap { background: #eab308; color: #fff; }
        }
        &.stat-block-chat {
          background: rgba($accent-green, 0.15);
          border-color: rgba($accent-green, 0.35);
          .stat-icon-wrap { background: $accent-green; color: #fff; }
        }
        &.stat-block-share {
          background: rgba($accent-cyan, 0.12);
          border-color: rgba($accent-cyan, 0.3);
          .stat-icon-wrap { background: $accent-cyan; color: #fff; }
        }

        // 原创/编辑图标
        &.stat-block-edit {
          background: rgba($accent-amber, 0.15);
          border-color: rgba($accent-amber, 0.35);
          .stat-icon-wrap { background: $accent-amber; color: #fff; }
        }

        // "更多"块:中性灰(不抢眼)+ 作为悬浮浮窗的定位锚点
        &.stat-block-more {
          background: rgba($overlay-rgb, 0.05);
          border-color: $border-light;
          cursor: help;
          position: relative;

          .stat-icon-wrap {
            background: rgba($overlay-rgb, 0.1);
            color: $text-muted;
          }

          .stat-value {
            color: $text-secondary;
          }

          // 原生 hover 浮窗:绝对定位在 more 块上方,卡片 DOM 内完全自控
          .stats-more-popover {
            // 默认隐藏
            visibility: hidden;
            opacity: 0;
            transition: opacity 150ms ease, transform 150ms ease, visibility 150ms;

            // 蓝色浮窗搭配白色文字
            position: absolute;
            bottom: calc(100% + 8px);
            left: 50%;
            // 水平方向:默认居中(translateX(-50%)),JS 在 hover 时根据视口边界
            // 设置 --stats-popover-offset 变量微调,避免最右侧卡片溢出
            transform: translateX(calc(-50% + var(--stats-popover-offset, 0px))) translateY(4px);
            z-index: 100;

            min-width: 220px;
            padding: 10px 14px;
            border-radius: $radius-base;
            background: #2563eb;
            border: 1px solid rgba($brand-start, 0.6);
            box-shadow: none;

            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px 18px;

            // 鼠标悬停 more 块或浮窗自身时显示
            pointer-events: none;
          }

          // hover 时显示浮窗
          &:hover .stats-more-popover {
            visibility: visible;
            opacity: 1;
            transform: translateX(calc(-50% + var(--stats-popover-offset, 0px))) translateY(0);
            pointer-events: auto;
          }

          // 浮窗内的每一项
          .stats-more-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            min-width: 0;

            .name {
              font-size: 12px;
              color: rgba(255, 255, 255, 0.78);
              font-weight: 600;
            }

            .value {
              font-size: 13px;
              font-weight: 700;
              color: #fff;
              font-variant-numeric: tabular-nums;
            }
          }
        }

        // 数据为 0 时:数字和图标淡化,背景保留彩色(避免变成"灰板")
        &.is-empty {
          .stat-icon-wrap {
            opacity: 0.5;
          }

          .stat-value {
            color: $text-muted;
            font-weight: 600;
          }
        }

        &:hover {
          transform: translateY(-1px);
          border-color: $border-active;
        }
      }
    }

    // 悬浮窗内的"更多数据"网格 —— 移到全局 <style> 块定义(el-tooltip 内容渲染到 body,
    // scoped CSS 里的 :deep() 编译后仍带外层选择器前缀,无法匹配 popper DOM)
    // 见 <style lang="scss"> 块末尾的全局 .account-stats-tooltip 样式

    .account-tags-label {
      font-size: 12px;
      color: $text-muted;
      font-weight: 600;
      flex: 0 0 auto;
      user-select: none;
    }

    .account-tags-viewport {
      // 按内容自适应,溢出时收缩并启用 mask + marquee
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      position: relative;

      // 仅溢出时渐隐边缘(正常情况保持 chip 完整显示)
      &.is-overflow {
        mask-image: linear-gradient(to right, transparent 0, black 12px, black calc(100% - 12px), transparent 100%);
        -webkit-mask-image: linear-gradient(to right, transparent 0, black 12px, black calc(100% - 12px), transparent 100%);
      }
    }

    .account-tags-track {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      width: max-content;
      padding-right: 6px;

      &.marquee {
        animation: tag-marquee 18s linear infinite;

        &:hover { animation-play-state: paused; }
      }
    }

    @keyframes tag-marquee {
      from { transform: translateX(0); }
      to { transform: translateX(-50%); }
    }

    .account-tag {
      position: relative;
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border: 1px solid;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      line-height: 16px;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all $transition-fast;

      &:hover {
        .account-tag-remove {
          opacity: 1;
          transform: scale(1);
        }
      }
    }

    .account-tag-remove {
      position: absolute;
      top: -5px;
      right: -5px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: $danger-color;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transform: scale(0.6);
      cursor: pointer;
      transition: all $transition-fast;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
      z-index: 1;

      &:hover {
        background: #dc2626;
        transform: scale(1.1);
      }
    }

    .tag-add-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      flex: 0 0 auto;
      border: 1px dashed rgba($overlay-rgb, 0.2);
      border-radius: 4px;
      background: transparent;
      color: $text-muted;
      cursor: pointer;
      font-size: 12px;
      transition: all $transition-base;

      &:hover {
        border-color: $brand-start;
        color: $brand-start;
        background: rgba($brand-start, 0.1);
      }
    }

    .card-footer {
      display: flex;
      align-items: center;
      padding-top: 12px;
      border-top: 1px solid $border-light;

      .card-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
      }

      .action-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 6px 8px;
        border: none;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: all $transition-base;
        background: rgba($overlay-rgb, 0.05);
        color: $text-secondary;
        white-space: nowrap;
        flex: 1 1 0;
        min-width: 0;

        .el-icon {
          font-size: 14px;
        }

        &:hover:not(:disabled) {
          transform: translateY(-1px);
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        &.is-blacklisted {
          opacity: 0.5;
          cursor: not-allowed;
        }

        &.check {
          background: rgba($success-color, 0.1);
          color: $success-color;
          &:hover:not(:disabled) { background: rgba($success-color, 0.2); box-shadow: 0 2px 10px rgba($success-color, 0.2); }
        }

        &.login {
          background: rgba($warning-color, 0.1);
          color: $warning-color;
          &:hover:not(:disabled) { background: rgba($warning-color, 0.2); box-shadow: 0 2px 10px rgba($warning-color, 0.2); }
        }

        &.sync {
          background: rgba($info-color, 0.1);
          color: $info-color;
          &:hover:not(:disabled) { background: rgba($info-color, 0.2); box-shadow: 0 2px 10px rgba($info-color, 0.2); }
        }

        &.creator {
          background: rgba($accent-cyan, 0.1);
          color: $accent-cyan;
          &:hover:not(:disabled) { background: rgba($accent-cyan, 0.2); box-shadow: none; }
        }

        &.delete {
          background: rgba($danger-color, 0.1);
          color: $danger-color;
          &:hover:not(:disabled) { background: rgba($danger-color, 0.2); box-shadow: 0 2px 10px rgba($danger-color, 0.2); }
        }
      }
    }
  }

  // Empty state
  .empty-state {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 300px;
    margin-bottom: 24px;

    .empty-content {
      text-align: center;
      padding: 48px;

      .empty-icon {
        font-size: 64px;
        color: $text-muted;
        margin-bottom: 16px;
      }

      h3 {
        font-size: 20px;
        font-weight: 600;
        color: $text-primary;
        margin: 0 0 8px;
      }

      p {
        font-size: 14px;
        color: $text-muted;
        margin: 0 0 24px;
      }
    }
  }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* ── 导入账号弹窗 ─────────────────────────────────────── */
.import-account-dialog {
  /* 紧凑化 dialog body / header / footer 间距 */
  :deep(.el-dialog__header) {
    padding: 14px 18px 10px;
    margin-right: 0;
  }
  :deep(.el-dialog__body) {
    padding: 14px 18px;
  }
  :deep(.el-dialog__footer) {
    padding: 10px 18px 14px;
  }

  .import-dialog-header {
    padding: 0;
    .import-dialog-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 22px;
      font-weight: 700;
      color: $text-primary;
      .title-icon {
        font-size: 24px;
        color: $brand-start;
      }
    }
    .import-dialog-sub {
      margin-top: 8px;
      font-size: 14px;
      color: $text-muted;
    }
  }

  .import-form-split {
    display: grid;
    grid-template-columns: minmax(200px, 2fr) minmax(0, 3fr);
    gap: 24px;
    min-height: 260px;

    .split-left,
    .split-right {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    /* 让左侧搜索框固定，列表区独立滚动 */
    .split-left {
      .platform-search {
        margin-bottom: 8px;
        flex-shrink: 0;
      }
      .platform-search :deep(.el-input__wrapper) {
        background: #fff;
        box-shadow: 0 0 0 1px rgba($overlay-rgb, 0.1) inset;
        border-radius: 8px;
        padding: 4px 12px;
        &:hover, &.is-focus {
          box-shadow: none;
        }
      }
      .platform-search :deep(.el-input__inner) {
        height: 36px;
        color: $text-primary;
        &::placeholder { color: rgba($overlay-rgb, 0.3); }
      }

      .platform-list {
        flex: 1;
        min-height: 0;
      }
    }

    .split-section-label {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 700;
      color: $text-primary;
      flex-shrink: 0;

      .dot {
        color: $brand-start;
        font-size: 8px;
      }
    }

    /* 左侧：扁平卡片列表（参考 LoginDialog.platform-card 风格） */
    .platform-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      overflow-y: auto;
      max-height: 360px;
      padding-right: 4px;

      /* 自定义滚动条 */
      &::-webkit-scrollbar { width: 6px; }
      &::-webkit-scrollbar-track { background: transparent; }
      &::-webkit-scrollbar-thumb {
        background: rgba($overlay-rgb, 0.12);
        border-radius: 999px;
        &:hover { background: rgba($overlay-rgb, 0.2); }
      }
    }

    .platform-card-flat {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 12px 14px;
      min-height: 60px;
      flex-shrink: 0;
      box-sizing: border-box;
      background: #fff;
      border: 1px solid $border;
      border-radius: $radius-sm;
      cursor: pointer;
      transition: all $transition-fast;
      position: relative;

      .card-logo-wrap {
        width: 32px;
        height: 32px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        .card-logo {
          width: 32px;
          height: 32px;
          border-radius: 4px;
          object-fit: contain;
        }
        .card-letter {
          font-size: 15px;
          font-weight: 700;
        }
      }

      .card-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;

        .card-name {
          font-size: 15px;
          font-weight: 700;
          color: $text-primary;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.3;
        }
        .card-meta {
          font-size: 11px;
          color: $text-muted;
        }
      }

      .card-check {
        font-size: 15px;
        color: $brand-start;
      }

      &:hover {
        background: #fafafa;
        border-color: #b9c2be;
      }

      &.is-selected {
        background: #f1f2f3;
        border-color: #bcc5c0;

        .card-meta {
          color: $brand-start;
        }
      }
    }

    .empty-platform {
      padding: 30px 12px;
      text-align: center;
      font-size: 12px;
      color: $text-muted;
    }

    /* 右侧：cookie 输入 */
    .import-textarea {
      flex: 1;
    }
    .import-textarea :deep(textarea) {
      font-family: var(--font-family);
      font-size: 14px;
      line-height: 1.6;
      padding: 12px;
      background: #fff;
      border: 1px solid rgba($overlay-rgb, 0.1);
      border-radius: 8px;
      color: $text-primary;
      transition: all $transition-base;
      height: 100%;
      min-height: 220px;

      &:focus {
        background: #fff;
        border-color: #8c9b94;
        box-shadow: 0 0 0 3px rgb(100 117 111 / 10%);
        outline: none;
      }
      &::placeholder {
        color: rgba($overlay-rgb, 0.25);
      }
    }

    .cookie-tip {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin-top: 8px;
      padding: 7px 9px;
      background: #fff;
      border: 0;
      border-radius: 6px;
      font-size: 12px;
      color: $text-secondary;
      line-height: 1.7;

      .el-icon {
        color: $brand-start;
        flex-shrink: 0;
        margin-top: 1px;
      }
    }
  }

  :deep(.el-dialog__body) { max-height: calc(100dvh - 220px); overflow-y: auto; }
  .platform-search :deep(.el-input__inner:focus-visible) { outline: none; }
  .platform-search :deep(.el-input__wrapper:focus-within) { box-shadow: 0 0 0 1px #8c9b94 inset; }
  :deep(.el-dialog__footer .el-button:not(.el-button--primary)) { background: #fff; }
  @media (max-width: 600px) {
    .import-form-split { grid-template-columns: minmax(0, 1fr); gap: 20px; }
    .import-form-split .platform-list { max-height: 190px; }
    .import-form-split .import-textarea :deep(textarea) { min-height: 180px; }
  }

  /* ── 进度阶段 ─────────────────────────────────────── */
  .import-progress {
    .import-progress-header {
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 16px;

      .platform-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px 6px 6px;
        background: rgba($overlay-rgb, 0.04);
        border: 1px solid rgba($overlay-rgb, 0.08);
        border-radius: 999px;
        font-size: 13px;

        .platform-letter {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          color: #fff;
          font-weight: 600;
          font-size: 13px;
        }
        .platform-name {
          color: $text-primary;
          font-weight: 600;
        }
      }
    }

    .progress-bar-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;

      .progress-bar {
        flex: 1;
        height: 6px;
        background: rgba($overlay-rgb, 0.06);
        border-radius: 999px;
        overflow: hidden;
        position: relative;

        .progress-bar-fill {
          height: 100%;
          background: #2563eb;
          border-radius: 999px;
          transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);

          &.is-error {
            background: #ef4444;
          }
        }
      }
      .progress-bar-text {
        font-size: 12px;
        color: $text-muted;
        font-variant-numeric: tabular-nums;
        min-width: 36px;
        text-align: right;
      }
    }

    .step-list {
      list-style: none;
      padding: 0;
      margin: 0 0 16px;

      .step-item {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        padding: 12px 0;
        position: relative;
        transition: opacity 0.3s;

        /* 步骤之间虚线连接 */
        &:not(:last-child)::after {
          content: '';
          position: absolute;
          left: 17px;
          top: 44px;
          bottom: -4px;
          width: 1px;
          background: rgba($overlay-rgb, 0.08);
        }

        .step-indicator {
          flex-shrink: 0;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: rgba($overlay-rgb, 0.04);
          border: 1px solid rgba($overlay-rgb, 0.1);
          color: $text-muted;
          font-size: 14px;
          font-weight: 600;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

          .step-icon {
            font-size: 22px;
            &.finish { color: #22c55e; }
            &.error { color: #ef4444; }
            &.process { color: $brand-start; }
          }
        }

        .step-content {
          flex: 1;
          min-width: 0;
          padding-top: 4px;

          .step-title {
            font-size: 14px;
            font-weight: 600;
            color: $text-primary;
            margin-bottom: 2px;
            transition: color 0.3s;
          }
          .step-description {
            font-size: 12px;
            color: $text-muted;
            line-height: 1.5;
            word-break: break-all;

            &.is-error {
              color: #fca5a5;
            }
          }
        }

        /* wait 状态：整体淡 */
        &.is-wait {
          opacity: 0.45;
        }

        /* process 状态：指示器脉动 */
        &.is-process .step-indicator {
          background: rgba($brand-start, 0.12);
          border-color: rgba($brand-start, 0.4);
          box-shadow: none;
        }

        /* finish 状态 */
        &.is-finish .step-indicator {
          background: rgba($success-color, 0.12);
          border-color: rgba($success-color, 0.4);
        }

        /* error 状态 */
        &.is-error .step-indicator {
          background: rgba($danger-color, 0.12);
          border-color: rgba($danger-color, 0.4);
        }
      }
    }

    /* ── 完成态：账号预览卡片 ───────────────────────── */
    .result-card {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 14px;
      margin-top: 4px;
      background: #f7f9fc;
      border: 1px solid rgba($brand-start, 0.25);
      border-radius: 12px;

      .result-avatar,
      .result-avatar-fallback {
        flex-shrink: 0;
        width: 48px;
        height: 48px;
        border-radius: 50%;
        object-fit: cover;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      }
      .result-avatar-fallback {
        display: flex;
        align-items: center;
        justify-content: center;
        background: #2563eb;
        color: #fff;
        font-size: 20px;
        font-weight: 600;
      }
      .result-info {
        flex: 1;
        min-width: 0;
        .result-name {
          font-size: 15px;
          font-weight: 600;
          color: $text-primary;
          margin-bottom: 2px;
        }
        .result-meta {
          font-size: 12px;
          color: $text-muted;
        }
      }
    }
  }

  /* footer 按钮 */
  .footer-btn {
    background: rgba($overlay-rgb, 0.06);
    border: 1px solid rgba($overlay-rgb, 0.12);
    color: $text-primary;
    &:hover {
      background: rgba($overlay-rgb, 0.12);
      border-color: rgba($overlay-rgb, 0.2);
    }
  }
  .footer-btn-primary {
    min-width: 110px;
    background: #2563eb;
    border: none;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    &:hover {
      opacity: 0.92;
      transform: translateY(-1px);
    }
  }
}

/* 完成态卡片上滑动画 */
.fade-up-enter-active,
.fade-up-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.fade-up-enter-from {
  opacity: 0;
  transform: translateY(12px);
}
.fade-up-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}
</style>

<style lang="scss" scoped>
.account-management {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 96px);
  min-height: 0;
  padding: 12px 16px 0;
  overflow: hidden;
  .account-filter-panel { background: #fff; border-radius: 18px; padding: 18px 20px; margin-bottom: 16px; flex-shrink: 0; }
  .page-header { margin: 0 0 18px; padding: 0; border: 0; background: transparent; }
  .search-bar { margin: 0; padding: 0; background: transparent; border: 0; display: flex; flex-wrap: wrap; gap: 10px; }
  .search-input { width: 280px; flex: 0 1 280px; }
  .status-filter { width: 132px; }
  .tag-filter-bar { margin: 14px 0 0; padding: 0; }
  .account-workspace { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 8fr); gap: 16px; align-items: stretch; flex: 1; min-height: 0; grid-template-rows: minmax(0, 1fr); }
  .account-platform-sidebar { background: #fff; border-radius: 18px; padding: 16px 12px; min-width: 0; min-height: 0; overflow-y: auto; }
  .account-platform-sidebar h2 { font-size: 14px; margin: 0 10px 16px; font-weight: 700; }
  .platform-tabs { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; background: transparent; border: 0; }
  .tab-item { width: 100%; display: flex; align-items: center; gap: 9px; padding: 11px 10px; border: 0; border-radius: 10px; background: transparent; color: #616873; }
  .tab-item.active { background: #ededed; color: #17191d; box-shadow: none; }
  .tab-label { flex: 1; text-align: left; }
  .tab-count { background: transparent; color: inherit; }
  .filter-platform-icon { width: 22px; height: 22px; object-fit: contain; border-radius: 5px; }
  .account-list-panel { min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .account-list-heading { display: flex; align-items: center; gap: 12px; margin: 0 0 12px; padding: 0 4px; flex-shrink: 0; }
  .account-list-heading h2 { font-size: 15px; margin: 0; }
  .account-list-heading > span { color: #858b95; font-size: 12px; }
  .account-grid { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0 4px 4px 0; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .account-card { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 6fr); grid-template-areas: 'identity summary' 'tags summary'; gap: 6px 12px; padding: 14px 16px; flex-shrink: 0; background: #fff; border: 0; border-radius: 16px; }
  .account-summary-right { grid-area: summary; display: grid; grid-template-columns: minmax(0, 1fr) 140px; grid-template-areas: 'stats actions'; gap: 14px; align-items: center; min-width: 0; }
  .account-card .card-body .user-info { width: 0; flex: 1; }
  .account-card:hover { transform: none; box-shadow: none; }
  .account-card::before { display: none; }
  .account-card .card-body { grid-area: identity; margin: 0; align-items: flex-start; min-width: 0; }
  .account-card .card-body .user-avatar { width: 44px; height: 44px; border: 0; }
  .account-card .user-info { min-width: 0; }
  .account-identity-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .account-card .card-body .user-info .user-name { font-size: 15px; font-weight: 800; max-width: 100%; }
  .identity-platform-icon { width: 20px; height: 20px; object-fit: contain; border-radius: 4px; }
  .platform-name, .account-identifier { font-size: 12px; color: #757d89; }
  .account-identifier { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .account-description { margin: 0; font-size: 12px; line-height: 20px; color: #616873; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .account-card .account-stats-row { grid-area: stats; margin: 0; align-self: center; background: transparent; border: 0; padding: 0; min-height: 0; }
  .account-card .account-stats-row .stat-block { background: #f2f5fa; border: 0; min-height: 76px; padding: 8px 5px; border-radius: 10px; gap: 3px; }
  .account-card .account-stats-row .stat-icon-wrap { display: flex; width: 22px; height: 22px; margin: 0; background: transparent; color: #425b80; }
  .account-card .account-stats-row .stat-icon-wrap svg { width: 18px; height: 18px; stroke-width: 1.8; }
  .account-card .account-stats-row .stat-block-follow { background: #edf6f3; }
  .account-card .account-stats-row .stat-block-follow .stat-icon-wrap { color: #357460; }
  .account-card .account-stats-row .stat-block-like { background: #fcf1f0; }
  .account-card .account-stats-row .stat-block-like .stat-icon-wrap { color: #a35757; }
  .account-card .account-stats-row .stat-value { color: #17191d; font-size: 20px; font-weight: 800; }
  .account-card .account-stats-row .stat-label { color: #757d89; font-size: 12px; }
  .account-card .account-tags-row { grid-area: tags; margin: 0; padding: 0 0 0 56px; border: 0; min-width: 0; }
  .account-card .card-footer { grid-area: actions; padding: 0; margin: 0; border: 0; align-self: center; }
  .account-card .card-footer .card-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .account-card .card-footer .action-btn { margin: 0; padding: 7px 4px; font-size: 12px; white-space: nowrap; }
  .account-card .card-footer .action-btn:is(.check, .login, .sync, .creator, .delete) { background: transparent; color: #616873; border: 1px solid transparent; font-weight: 600; }
  .account-card .card-footer .action-btn:is(.check, .login, .sync, .creator, .delete):hover:not(:disabled) { background: #eceff3; color: #20242b; box-shadow: none; transform: none; }
  .account-card .card-footer .action-btn.delete:hover:not(:disabled) { color: #dc2626; background: #fff1f2; }
  .account-card .account-stats-row .stat-block-empty { background: transparent; border: 0; padding: 4px; font-size: 12px; }
  .account-card .account-stats-row .stat-block-more { background: #f4f4f5; }
  .account-card .card-footer { border-left: 1px solid #eef0f3; padding-left: 10px; }
  .account-card .card-footer .action-btn.sync { color: #2563eb; background: #f2f6ff; }
  .empty-state { background: #fff; border-radius: 16px; }
  .platform-tabs .tab-item { min-height: 76px; padding: 14px 12px; gap: 12px; background: #f8f9fa; border: 1px solid transparent; text-align: left; }
  .platform-tabs .tab-item.active, .platform-tabs .tab-item.active:hover { background: #ededed; color: #20242b; border-color: transparent; box-shadow: none; }
  .platform-tabs .tab-item:hover { background: #f0f2f5; }
  .platform-tabs .tab-item .filter-platform-icon, .platform-tabs .tab-item > .el-icon { width: 30px; height: 30px; font-size: 26px; flex-shrink: 0; }
  .platform-filter-copy { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .platform-tabs .tab-item .tab-label { font-size: 16px; font-weight: 800; color: #252a32; }
  .platform-filter-description { font-size: 11px; font-weight: 500; line-height: 1.5; color: #7a8290; }
  .account-card .account-stats-row .stat-block.stat-block { display: grid; grid-template-columns: 24px minmax(0, 1fr); grid-template-areas: 'icon value' 'icon label'; align-content: center; align-items: center; justify-items: start; gap: 6px 8px; padding: 12px 10px; min-height: 78px; }
  .account-card .account-stats-row .stat-block.stat-block .stat-icon-wrap { grid-area: icon; width: 24px; height: 28px; border-radius: 0; background: transparent; color: #526b8a; margin: 0; }
  .account-card .account-stats-row .stat-block.stat-block .stat-icon-wrap svg { width: 22px; height: 22px; }
  .account-card .account-stats-row .stat-block.stat-block .stat-value { grid-area: value; margin: 0; line-height: 1.15; }
  .account-card .account-stats-row .stat-block.stat-block .stat-label { grid-area: label; width: 100%; margin: 0; font-size: 11px; line-height: 1.4; white-space: normal; overflow: visible; text-align: left; }
  .account-card .account-stats-row .stat-block.stat-block-follow .stat-icon-wrap { color: #367968; }
  .account-card .account-stats-row .stat-block.stat-block-like .stat-icon-wrap { color: #a65c6a; }
  .account-card .card-footer .action-btn:is(.check, .creator) { background: #eef1f5; color: #536174; }
  .account-card .card-footer .action-btn.sync { background: #eaf1ff; color: #3165c7; }
  .account-card .card-footer .action-btn.login { background: #fff3e2; color: #956019; }
  .account-card .card-footer .action-btn.delete { background: #fbefef; color: #a85d64; }
  .account-card .card-footer .action-btn { min-height: 34px; border-radius: 8px; }
  .account-platform-tag, .account-status-tag { display: inline-flex; align-items: center; justify-content: center; height: 26px; padding: 0 8px; border: 1px solid transparent; border-radius: 6px; font-size: 12px; font-weight: 600; line-height: 1; white-space: nowrap; box-sizing: border-box; }
  .account-platform-tag { background: color-mix(in srgb, var(--platform-color) 9%, white); color: var(--platform-color); }
  .account-status-tag { gap: 5px; }
  .account-status-tag svg { flex-shrink: 0; }
  .account-status-tag.normal { color: #079447; background: #e8faef; }
  .account-status-tag.pending { color: #777; background: #f3f4f5; }
  .account-status-tag.error { color: #b45309; background: #fff7ed; }
  .filter-health-error { color: #e33d50; font-weight: 700; }
  .filter-health-normal { color: #139c68; font-weight: 600; }
  .account-card .account-stats-row .stat-block.stat-block { display: grid; grid-template-columns: 18px max-content; grid-template-areas: 'icon value' 'label label'; justify-content: center; justify-items: center; flex: 1 1 80px; background: transparent; border: 0; border-radius: 0; min-height: 56px; padding: 4px 8px; gap: 6px; }
  .account-card .account-stats-row .stat-block.stat-block-follow { background: transparent; }
  .account-card .account-stats-row .stat-block.stat-block-like { background: transparent; }
  .account-card .account-stats-row .stat-block.stat-block-more { background: transparent; }
  .account-card .account-stats-row .stat-block.stat-block .stat-value { color: #171b23; font-size: 22px; font-weight: 900; font-variant-numeric: tabular-nums; letter-spacing: -0.4px; }
  .account-card .account-stats-row .stat-block.stat-block .stat-label { color: #677080; font-weight: 600; line-height: 1.5; }
  .account-card .account-stats-row .stat-block.stat-block .stat-icon-wrap { opacity: .85; }
  .account-list-panel { container-type: inline-size; container-name: account-list; }
  .account-card .account-stats-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 0; }
  .account-card .account-stats-row .stat-block.stat-block:first-child { padding-left: 8px; }
  .account-card .account-stats-row .stat-block.stat-block + .stat-block { border-left: 1px solid #e2e6eb; }
  .account-card .account-stats-row .stat-block.stat-block:hover { background: transparent; box-shadow: none; transform: none; }
  .account-card .account-stats-row .stat-block.stat-block .stat-label { width: auto; white-space: nowrap; text-align: center; }
  .account-card .account-stats-row .stat-block.stat-block .stat-icon-wrap { width: 18px; height: 22px; flex-shrink: 0; }
  .account-card .account-stats-row .stat-block.stat-block .stat-icon-wrap svg { width: 18px; height: 18px; }
  .account-card .account-stats-row .stat-block.stat-block .stat-value { white-space: nowrap; font-size: clamp(18px, 2cqi, 22px); }
  .account-card .account-stats-row .stat-block.stat-block .stat-label { overflow-wrap: normal; word-break: keep-all; }
  .platform-filter-description { display: flex; flex-wrap: wrap; column-gap: 3px; }
  .filter-health-error, .filter-health-normal { white-space: nowrap; }
  .search-bar > .el-button { margin-left: 0; }
  .page-header .header-content { align-items: flex-start; gap: 16px; }
  .page-header .header-text h1 { font-size: 24px; margin: 0 0 10px; }
  .account-health-filters { display: flex; flex-wrap: wrap; gap: 6px; }
  .health-filter { display: inline-flex; align-items: center; gap: 7px; border: 0; border-radius: 6px; padding: 5px 8px; background: transparent; color: #687180; font: inherit; font-size: 12px; cursor: pointer; }
  .health-filter strong { font-size: 14px; color: #20242b; font-weight: 800; }
  .health-filter.healthy { color: #139c68; }
  .health-filter.unhealthy { color: #e33d50; }
  .health-filter.selected { background: #f0f2f5; color: #20242b; }
  .health-filter.healthy.selected { background: #e8faef; color: #079447; }
  .health-filter.unhealthy.selected { background: #fff0f2; color: #e33d50; }
  .health-filter:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
  .search-bar { align-items: center; }
  .sort-filter { width: 150px; }
  .toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
  .toolbar-actions > .el-button { margin-left: 0; }
  .account-filter-panel .search-bar {
    --el-color-primary: #64756f;
    --el-border-color-hover: #aeb8b4;
  }
  .account-filter-panel .search-bar :deep(.el-input__wrapper),
  .account-filter-panel .search-bar :deep(.el-select__wrapper) {
    background: #fff;
    border: 1px solid #e1e5e3;
    border-radius: 9px;
    box-shadow: none;
    transition: border-color .18s ease, box-shadow .18s ease;
  }
  .account-filter-panel .search-bar :deep(.el-input__wrapper:hover),
  .account-filter-panel .search-bar :deep(.el-select__wrapper:hover) { border-color: #b9c2be; }
  .account-filter-panel .search-bar :deep(.el-input__wrapper.is-focus),
  .account-filter-panel .search-bar :deep(.el-select__wrapper.is-focused),
  .account-filter-panel .search-bar :deep(.el-input__wrapper:focus-within),
  .account-filter-panel .search-bar :deep(.el-select__wrapper:focus-within) {
    border-color: #8c9b94;
    box-shadow: 0 0 0 3px rgb(100 117 111 / 10%);
    outline: none;
  }
  .account-filter-panel .search-bar :deep(input:focus-visible) { outline: none; }
  .account-filter-panel .search-bar .el-button,
  .account-filter-panel .header-actions .import-btn {
    background: #fff;
    border-color: #e1e5e3;
    color: #525d59;
    box-shadow: none;
  }
  .account-filter-panel .search-bar .el-button:hover:not(:disabled),
  .account-filter-panel .header-actions .import-btn:hover:not(:disabled) {
    background: #fff;
    border-color: #9baaa3;
    color: #263e33;
  }
  .account-filter-panel .search-bar .el-button:focus-visible,
  .platform-tabs .tab-item:focus-visible { outline: 2px solid #82988d; outline-offset: 2px; }


  @container account-list (max-width: 900px) {
    .account-card { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'identity' 'tags' 'summary'; gap: 10px; }
    .account-summary-right { grid-template-columns: minmax(0, 1fr) 150px; }
    .account-card .card-body .user-info { width: auto; }
  }
  @container account-list (max-width: 560px) {
    .account-summary-right { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'stats' 'actions'; gap: 10px; }
    .account-card .card-footer { border: 0; padding: 0; }
    .account-card .card-footer .card-actions { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
    .account-card .card-footer .action-btn { min-height: 40px; }
    .account-card .account-tags-row { padding-left: 0; }
  }
  @container account-list (max-width: 360px) {
    .account-card { padding: 12px; }
    .account-card .card-footer .card-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .account-identity-heading { gap: 5px; }
    .account-status-tag { font-size: 11px; padding-inline: 6px; }
  }
  @media (max-width: 1100px) {
    .account-workspace { grid-template-columns: minmax(160px, 2fr) minmax(0, 8fr); gap: 12px; }
    .page-header .header-content { flex-wrap: wrap; gap: 12px; }
    .search-input { flex: 1 1 220px; width: auto; }
  }
  @media (max-width: 760px) {
    height: auto;
    min-height: calc(100dvh - 80px);
    overflow: visible;
    padding: 0;
    .account-filter-panel { padding: 16px; }
    .page-header .header-text h1 { font-size: 22px; }
    .page-header .header-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .page-header .header-actions .el-button { margin-left: 0; }
    .search-bar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .search-input { grid-column: 1 / -1; width: 100%; }
    .sort-filter { width: 100%; }
    .toolbar-actions { grid-column: 1 / -1; margin-left: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .toolbar-actions > .el-button { padding-inline: 4px; min-height: 38px; }
    .search-bar > .el-button { min-width: 0; padding-inline: 8px; min-height: 38px; }
    .tag-filter-bar { flex-wrap: wrap; }
    .account-workspace { display: flex; flex-direction: column; gap: 14px; }
    .account-platform-sidebar { width: 100%; box-sizing: border-box; padding: 10px; overflow: hidden; }
    .account-platform-sidebar h2 { display: none; }
    .platform-tabs { flex-direction: row; overflow-x: auto; scrollbar-width: thin; padding-bottom: 4px; }
    .platform-tabs .tab-item { width: auto; min-width: 166px; flex-shrink: 0; min-height: 68px; padding: 10px; }
    .account-list-panel { width: 100%; overflow: visible; }
    .account-grid { flex: auto; overflow: visible; padding: 0; }
    .empty-state { min-height: 180px; margin-bottom: 0; }
    .empty-state .empty-content { padding: 24px 12px; }
  }
}
</style>
