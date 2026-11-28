<template>
  <div class="draft-box">
    <div class="draft-header">
      <div class="draft-heading"><h2>草稿箱</h2><span class="draft-count">{{ currentTabTotal }} 个草稿</span></div>
      <div class="draft-tabs" role="group" aria-label="草稿类型">
        <button :class="{ active: activeTab === 'video' }" :aria-pressed="activeTab === 'video'" @click="activeTab = 'video'">视频草稿 <span>{{ videoDrafts.length }}</span></button>
        <button :class="{ active: activeTab === 'image' }" :aria-pressed="activeTab === 'image'" @click="activeTab = 'image'">图集草稿 <span>{{ imageDrafts.length }}</span></button>
      </div>

    <!-- Batch operations toolbar -->
    <div class="draft-toolbar" :class="{ 'is-active': selectMode }">
      <el-button
        v-if="!selectMode"
        size="default"
        :icon="Select"
        class="toolbar-trigger"
        @click="toggleSelectMode"
      >
        多选
      </el-button>

      <template v-else>
        <el-checkbox
          :model-value="isAllSelected"
          :indeterminate="isIndeterminate"
          class="toolbar-select-all"
          @change="toggleSelectAll"
        >
          全选
        </el-checkbox>

        <div class="selected-info">
          <el-icon class="selected-icon"><Check /></el-icon>
          <span>已选 <strong>{{ selection.size }}</strong> / {{ currentTabTotal }}</span>
        </div>

        <div class="toolbar-spacer"></div>

        <el-button
          size="default"
          :icon="Promotion"
          type="primary"
          :disabled="selection.size === 0 || isPublishing"
          @click="onBatchPublish"
        >
          批量发布<template v-if="selection.size > 0"> ({{ selection.size }})</template>
        </el-button>
        <el-button
          size="default"
          :icon="Delete"
          :disabled="selection.size === 0"
          @click="onBatchDelete"
        >
          批量删除
        </el-button>
        <el-button
          size="default"
          :icon="Close"
          class="toolbar-exit"
          @click="toggleSelectMode"
        >
          退出多选
        </el-button>
      </template>
    </div>

    </div>

    <!-- Video Drafts -->
    <template v-if="activeTab === 'video'">
      <div v-if="!loading && videoDrafts.length === 0" class="empty-state">
        <el-empty description="还没有保存的视频草稿">
          <el-button type="primary" @click="router.push('/publish-center')">去发布视频</el-button>
        </el-empty>
      </div>

      <div v-else class="draft-grid">
        <div
          v-for="draft in videoDrafts"
          :key="draft.id"
          class="draft-card"
          :class="{
            'is-selected': selection.has(draft.id),
            'select-mode': selectMode,
          }"
          @click="onCardClick(draft.id)"
        >
          <div
            v-if="selectMode"
            class="card-selector"
            :class="{ 'is-checked': selection.has(draft.id) }"
            @click.stop="toggleSelection(draft.id, !selection.has(draft.id))"
          >
            <el-icon class="selector-icon"><Check /></el-icon>
          </div>
          <div class="card-cover">
            <img
              v-if="draft.cover_path"
              :src="getCoverUrl(draft.cover_path)"
              alt="封面"
              loading="lazy"
            />
            <div v-else class="cover-placeholder">
              <el-icon :size="32"><Picture /></el-icon>
            </div>
            <span v-if="draft.video_duration" class="duration-badge">
              {{ formatDuration(draft.video_duration) }}
            </span>
          </div>

          <div class="card-body">
            <div class="card-title">{{ draft.title || '无标题' }}</div>

            <div v-if="draft.channels_summary && draft.channels_summary.length" class="card-channels">
              <div class="channels-track">
                <span v-for="ch in draft.channels_summary" :key="ch.platform" class="channel-tag">
                  <img
                    v-if="getPlatformLogo(ch.platform)"
                    :src="getPlatformLogo(ch.platform)"
                    class="channel-icon"
                  />
                  {{ ch.name }} × {{ ch.count }}
                </span>
              </div>
            </div>

            <div class="card-meta">
              <span v-if="draft.video_file_size">{{ formatFileSize(draft.video_file_size) }}</span>
              <span>更新于 {{ formatTime(draft.updated_at) }}</span>
            </div>
          </div>

          <div class="card-actions">
            <button class="action-btn action-edit" @click.stop="editVideoDraft(draft.id)">
              <el-icon><Edit /></el-icon> 继续编辑
            </button>
            <button class="action-btn action-delete" @click.stop="confirmDelete(draft.id, 'video')">
              <el-icon><Delete /></el-icon> 删除
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Batch draft publish dialog -->
    <BatchDraftPublishDialog
      v-model:visible="dialogVisible"
      :drafts="dialogDrafts"
      :failures="dialogFailures"
      @confirm="onDialogConfirm"
    />

    <!-- Image Drafts -->
    <template v-if="activeTab === 'image'">
      <div v-if="!loading && imageDrafts.length === 0" class="empty-state">
        <el-empty description="还没有保存的图集草稿">
          <el-button type="primary" @click="router.push('/image-publish')">去发布图集</el-button>
        </el-empty>
      </div>

      <div v-else class="draft-grid">
        <div
          v-for="draft in imageDrafts"
          :key="draft.id"
          class="draft-card"
          :class="{
            'is-selected': selection.has(draft.id),
            'select-mode': selectMode,
          }"
          @click="onCardClick(draft.id)"
        >
          <div
            v-if="selectMode"
            class="card-selector"
            :class="{ 'is-checked': selection.has(draft.id) }"
            @click.stop="toggleSelection(draft.id, !selection.has(draft.id))"
          >
            <el-icon class="selector-icon"><Check /></el-icon>
          </div>
          <div class="card-cover">
            <img
              v-if="draft.cover_path"
              :src="getCoverUrl(draft.cover_path)"
              alt="封面"
              loading="lazy"
            />
            <div v-else class="cover-placeholder">
              <el-icon :size="32"><Picture /></el-icon>
            </div>
          </div>

          <div class="card-body">
            <div class="card-title">{{ getImageDraftTitle(draft) || '无标题' }}</div>

            <div v-if="draft.channels_summary && draft.channels_summary.length" class="card-channels">
              <div class="channels-track">
                <span v-for="ch in draft.channels_summary" :key="ch.platform" class="channel-tag">
                  <img
                    v-if="getPlatformLogo(ch.platform)"
                    :src="getPlatformLogo(ch.platform)"
                    class="channel-icon"
                  />
                  {{ ch.name }} × {{ ch.count }}
                </span>
              </div>
            </div>

            <div class="card-meta">
              <span>更新于 {{ formatTime(draft.updated_at) }}</span>
            </div>
          </div>

          <div class="card-actions">
            <button class="action-btn action-edit" @click.stop="editImageDraft(draft.id)">
              <el-icon><Edit /></el-icon> 继续编辑
            </button>
            <button class="action-btn action-delete" @click.stop="confirmDelete(draft.id, 'image')">
              <el-icon><Delete /></el-icon> 删除
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Picture, Edit, Delete, Check, Select, Promotion, Close } from '@/icons'
import { draftApi } from '@/api/draft'
import { imagePublishApi } from '@/api/imagePublish'
import { getPlatformByKey } from '@/config/platforms'
import { getFileUrl } from '@/utils/storage'
import BatchDraftPublishDialog from '@/components/BatchDraftPublishDialog.vue'

const router = useRouter()
const activeTab = ref('video')
const videoDrafts = ref([])
const imageDrafts = ref([])
const loading = ref(true)

// Batch operations state
const selection = ref(new Set())           // 选中的草稿 id
const selectMode = ref(false)              // 多选模式开关
const dialogVisible = ref(false)
const dialogDrafts = ref([])                // 给 dialog 的草稿列表
const dialogFailures = ref([])              // 校验失败列表
const isPublishing = ref(false)

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5409'

function getCoverUrl(path) {
  return path?.startsWith('/api/') ? path : getFileUrl(path)
}

function getPlatformLogo(platformKey) {
  const p = getPlatformByKey(platformKey)
  return p?.logo || null
}

function getImageDraftTitle(draft) {
  // 优先使用 title 字段（后端已提取）
  if (draft.title && draft.title !== '无标题') {
    return draft.title
  }
  // 从 draft_data 中提取
  if (draft.draft_data) {
    const pc = draft.draft_data.platformConfigs || {}
    for (const key of ['douyin', 'xiaohongshu', 'kuaishou']) {
      const title = pc[key]?.title
      if (title && title.trim()) {
        return title.trim()
      }
    }
  }
  return ''
}

function formatDuration(seconds) {
  if (!seconds) return ''
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatFileSize(bytes) {
  if (!bytes) return ''
  if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB'
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  return (bytes / 1024).toFixed(0) + ' KB'
}

function formatTime(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  const now = new Date()
  const diff = now - date
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (hours < 24) return `${hours} 小时前`
  if (days < 7) return `${days} 天前`
  return date.toLocaleDateString('zh-CN')
}

function editVideoDraft(id) {
  router.push(`/publish-center?draft=${id}`)
}

function editImageDraft(id) {
  router.push(`/image-publish?draft=${id}`)
}

async function confirmDelete(id, type) {
  const typeName = type === 'video' ? '视频' : '图集'
  try {
    await ElMessageBox.confirm(`确定删除这个${typeName}草稿吗？`, '删除确认', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await draftApi.deleteDraft(id)
    ElMessage.success('草稿已删除')
    await loadAllDrafts()
  } catch {
    // cancelled or error
  }
}

async function loadAllDrafts() {
  loading.value = true
  try {
    // 统一从 /api/v2/drafts 获取，根据 type 分类
    const [videoResp, imageResp] = await Promise.all([
      draftApi.getDrafts('video'),
      draftApi.getDrafts('image')
    ])
    videoDrafts.value = videoResp.data || []
    imageDrafts.value = imageResp.data || []
  } catch (e) {
    console.error('Failed to load drafts:', e)
  } finally {
    loading.value = false
  }
}

onMounted(loadAllDrafts)

// ===== Batch operations =====

const currentTabTotal = computed(() => getCurrentDrafts().length)
const isAllSelected = computed(() => {
  const total = currentTabTotal.value
  return total > 0 && selection.value.size >= total
})
const isIndeterminate = computed(() => {
  return selection.value.size > 0 && selection.value.size < currentTabTotal.value
})

function toggleSelectMode() {
  selectMode.value = !selectMode.value
  if (!selectMode.value) {
    selection.value = new Set()
  }
}

function toggleSelectAll(checked) {
  if (checked) {
    selection.value = new Set(getCurrentDrafts().map((d) => d.id))
  } else {
    selection.value = new Set()
  }
}

function onCardClick(id) {
  if (!selectMode.value) return
  toggleSelection(id, !selection.value.has(id))
}

function clearSelection() {
  selection.value = new Set()
}

function toggleSelection(id, checked) {
  if (checked) selection.value.add(id)
  else selection.value.delete(id)
  // 触发响应式更新（Set 本身无深度响应）
  selection.value = new Set(selection.value)
}

function getCurrentDrafts() {
  return activeTab.value === 'video' ? videoDrafts.value : imageDrafts.value
}

async function onBatchDelete() {
  const count = selection.value.size
  if (count === 0) return
  try {
    await ElMessageBox.confirm(
      `确认删除选中的 ${count} 个草稿？此操作不可恢复。`,
      '批量删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }

  const ids = [...selection.value]
  try {
    const resp = await draftApi.batchDeleteDrafts(ids)
    const { deleted = [], failed = [] } = resp || {}
    if (deleted.length) {
      ElMessage.success(`已删除 ${deleted.length} 个草稿`)
      // 从本地列表移除
      videoDrafts.value = videoDrafts.value.filter((d) => !deleted.includes(d.id))
      imageDrafts.value = imageDrafts.value.filter((d) => !deleted.includes(d.id))
    }
    if (failed.length) {
      ElMessage.warning(`${failed.length} 个草稿删除失败：${failed.map((f) => f.reason).join('; ')}`)
    }
    selection.value = new Set()
  } catch (e) {
    ElMessage.error(`批量删除失败：${e.message || e}`)
  }
}

function extractPlatforms(draft) {
  // 从 channels_summary（list of {platform, name, count}）提取平台 key 列表
  const list = draft?.channels_summary || []
  return list.map((c) => c.platform).filter(Boolean)
}

async function onBatchPublish() {
  const ids = [...selection.value]
  const current = getCurrentDrafts()
  // 仅推送当前 tab 下选中的草稿
  dialogDrafts.value = current
    .filter((d) => ids.includes(d.id))
    .map((d) => ({
      id: d.id,
      type: d.type,
      title: d.title,
      platforms: extractPlatforms(d),
    }))
  dialogFailures.value = []
  dialogVisible.value = true
}

async function onDialogConfirm(confirmedIds) {
  dialogVisible.value = false
  if (!confirmedIds || confirmedIds.length === 0) return

  isPublishing.value = true
  const isImage = activeTab.value === 'image'
  try {
    // 根据当前 tab 调不同的批量发布端点
    const resp = isImage
      ? await imagePublishApi.batchPublishImageDrafts(confirmedIds)
      : await draftApi.batchPublishVideoDrafts(confirmedIds)
    const { task_ids = [], failed = [] } = resp || {}
    if (task_ids.length) {
      ElMessage.success({
        message: `已入队 ${task_ids.length} 个任务，去任务中心查看 →`,
        duration: 4000,
      })
    }
    if (failed.length) {
      ElMessage.warning({
        message: `${failed.length} 个草稿发布失败：${failed.map((f) => f.reason).join('; ')}`,
      })
    }
    selection.value = new Set()
  } catch (e) {
    ElMessage.error({ message: `批量发布失败：${e?.message || e}` })
  } finally {
    isPublishing.value = false
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables.scss' as *;

.draft-box {
  padding: 24px;
  min-height: 100%;
}

.draft-header {
  display:grid;
  grid-template-columns:1fr auto;
  align-items:center;
  gap:18px;
  margin-bottom:22px;
  padding:22px;
  background:#fff;
  border:1px solid #edf0f5;
  border-radius:20px;
}
.draft-heading { display:flex; align-items:center; gap:12px; }
.draft-heading h2 { margin:0; font-size:22px; font-weight:650; color:$text-primary; }
.draft-count { font-size:12px; color:$text-muted; }
.draft-tabs { display:flex; align-items:center; gap:4px; padding:4px; background:#f3f5f9; border-radius:12px; grid-column:1; grid-row:2; justify-self:start; }
.draft-tabs button { display:flex; align-items:center; gap:9px; border:0; border-radius:9px; padding:9px 15px; background:transparent; color:$text-secondary; font:inherit; font-size:13px; cursor:pointer; transition:background .2s,color .2s; }
.draft-tabs button.active { color:#2563eb; background:#fff; box-shadow:0 2px 6px #172d5210; font-weight:600; }
.draft-tabs button span { font-size:11px; font-variant-numeric:tabular-nums; opacity:.75; }
.draft-header .draft-toolbar { grid-column:2; grid-row:2; margin:0; padding:0; justify-content:flex-end; }
.draft-header .draft-toolbar.is-active { grid-column:1 / -1; grid-row:3; padding:12px; }
@media (max-width:640px) { .draft-header { gap:12px; } .draft-tabs button { padding:8px 10px; } .draft-header .draft-toolbar { grid-column:1 / -1; grid-row:3; justify-content:flex-start; } }

.draft-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 24px;
}

.draft-card {
  position: relative;
  background: #fff;
  border: 1px solid #dfe5ee;
  border-radius: 18px;
  box-shadow: 0 3px 12px rgba(28, 46, 76, .035);
  overflow: hidden;
  transition: $transition-base;
  display: flex;
  flex-direction: column;
}

.draft-card:hover { border-color:#b9ccec; box-shadow:0 8px 24px rgba(28,46,76,.08); }

.card-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #edf0f5;
  border-bottom:1px solid #e8edf4;
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display:block;
  }

  .cover-placeholder {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: $text-muted;
  }

  .duration-badge {
    position: absolute;
    bottom: 8px;
    right: 8px;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    font-size: 12px;
    padding: 2px 6px;
    border-radius: 4px;
  }
}

.card-body {
  padding: 18px 20px;
  flex: 1;
}

.card-title {
  font-size: 16px;
  font-weight: 650;
  line-height:1.6;
  color: #202b3d;
  display:-webkit-box;
  -webkit-line-clamp:2;
  -webkit-box-orient:vertical;
  overflow:hidden;
  margin-bottom:12px;
}

.card-channels {
  overflow: hidden;
  margin-bottom: 8px;
}

.channels-track {
  display:flex;
  flex-wrap:wrap;
  gap:7px;
}


.channel-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: $text-secondary;
  background: rgba($overlay-rgb, 0.06);
  padding: 4px 8px;
  border-radius: 7px;
  flex-shrink: 0;
}

.channel-icon {
  width: 16px;
  height: 16px;
  border-radius: 2px;
}


.card-meta {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: #59677b;
  margin-top:14px;
  flex-wrap:wrap;
}

.card-actions {
  display: flex;
  border-top: 1px solid #edf0f5;
  margin-top: auto;
  padding:12px 16px;
  gap:10px;
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 0;
  border: none;
  background: transparent;
  color: $text-secondary;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: $transition-base;

  border-radius:9px;
  &.action-edit { background:#edf3ff; color:#2563eb; flex:2; }
  &.action-delete { flex:1; color:#6b7687; }

  &.action-edit:hover {
    background: rgba($info-color, 0.1);
    color: #409eff;
  }

  &.action-delete:hover {
    background: rgba($danger-color, 0.1);
    color: #f56c6c;
  }
}

.draft-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: $radius-card;
  border: 1px solid transparent;
  transition: $transition-base;

  &.is-active {
    background: #f7f9fc;
    border-color: $border-active;
    box-shadow: none;
    backdrop-filter: blur(8px);
    padding: 10px 16px;
  }
}

.toolbar-trigger {
  --el-button-bg-color: rgba($overlay-rgb, 0.04);
  --el-button-border-color: rgba($overlay-rgb, 0.12);
  --el-button-hover-bg-color: rgba($brand-start, 0.12);
  --el-button-hover-border-color: rgba($brand-start, 0.4);
  --el-button-hover-text-color: lighten($brand-start, 12%);
  --el-button-text-color: $text-secondary;
}

.toolbar-select-all {
  :deep(.el-checkbox__label) {
    color: $text-secondary;
    font-size: 13px;
  }
}

.toolbar-exit {
  --el-button-bg-color: rgba($overlay-rgb, 0.03);
  --el-button-border-color: rgba($overlay-rgb, 0.12);
  --el-button-text-color: $text-secondary;
  --el-button-hover-bg-color: rgba($accent-rose, 0.12);
  --el-button-hover-border-color: rgba($accent-rose, 0.4);
  --el-button-hover-text-color: lighten($accent-rose, 8%);
  --el-button-active-bg-color: rgba($accent-rose, 0.16);
  --el-button-active-border-color: rgba($accent-rose, 0.5);
  --el-button-active-text-color: lighten($accent-rose, 12%);
}

.toolbar-spacer {
  flex: 1;
}

.selected-info {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  background: #f7f9fc;
  border: 1px solid rgba($brand-start, 0.25);
  color: lighten($brand-start, 12%);
  font-size: 13px;
  border-radius: 999px;
  font-variant-numeric: tabular-nums;

  .selected-icon {
    font-size: 12px;
    color: $brand-start;
  }

  strong {
    color: $text-primary;
    font-weight: 600;
  }
}

.draft-card {
  position: relative;
  transition: $transition-base;

  &.select-mode {
    cursor: pointer;
  }

  &:hover:not(.is-selected) {
    border-color: rgba($overlay-rgb, 0.15);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  }

  &.is-selected {
    border-color: rgba($brand-start, 0.5);
    background: #f7f9fc;
    box-shadow: none;
    transform: translateY(-2px);
  }
}

.card-selector {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 3;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(8px);
  border: 1.5px solid rgba($overlay-rgb, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: $transition-base;
  opacity: 0;
  transform: scale(0.85);

  .selector-icon {
    font-size: 14px;
    color: white;
    opacity: 0;
    transform: scale(0.5);
    transition: $transition-base;
  }

  .draft-card.select-mode:hover & {
    opacity: 1;
    transform: scale(1);
  }

  .draft-card.is-selected & {
    opacity: 1;
    transform: scale(1);
    background: $brand-fill;
    border-color: transparent;
    box-shadow: none;

    .selector-icon {
      opacity: 1;
      transform: scale(1);
    }
  }
}
</style>
