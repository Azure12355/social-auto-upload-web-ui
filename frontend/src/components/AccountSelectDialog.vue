<template>
  <el-dialog
    :model-value="modelValue"
    title="选择账号"
    width="min(1180px, calc(100vw - 40px))"
    align-center
    :close-on-click-modal="false"
    class="account-select-dialog"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="account-dialog-body">
      <!-- 左:渠道筛选 -->
      <div class="account-section platform-section">
        <div class="account-section-header">
          <span class="account-section-title">渠道筛选</span>
          <span class="account-section-count">已选 {{ selectedPlatformNames.size }}</span>
        </div>
        <div class="platform-list">
          <label
            v-for="p in platforms"
            :key="p.key"
            :class="['platform-item', 'cursor-pointer', { active: selectedPlatformNames.has(p.name) }]"
          >
            <el-checkbox
              :model-value="selectedPlatformNames.has(p.name)"
              @change="togglePlatform(p.name)"
            />
            <span class="platform-badge">
              <img v-if="p.logo" :src="p.logo" :alt="p.name" class="platform-badge-img">
              <template v-else>{{ p.letter }}</template>
            </span>
            <span class="platform-name">{{ p.name }}</span>
          </label>
          <div v-if="platforms.length === 0" class="empty-hint">暂无可选渠道</div>
        </div>
      </div>

      <!-- 中:账号卡片 -->
      <div class="account-section accounts-section">
        <div class="account-section-header">
          <span class="account-section-title">账号</span>
          <span class="account-section-count">已选 {{ tempSelectedAccounts.length }} / {{ accountStore.accounts.length }}</span>
          <el-button size="small" class="ml-auto select-all-button" :disabled="validFilteredAccounts.length === 0" @click="toggleSelectAll">
            {{ isAllSelected ? '取消全选' : '一键全选' }}
          </el-button>
        </div>
        <div class="account-grid">
          <div
            v-for="account in filteredAccounts"
            :key="account.id"
            :class="['account-card', { selected: tempSelectedAccounts.includes(account.id), disabled: account.status !== '正常' }]"
            @click="account.status === '正常' && toggleAccount(account.id)"
          >
            <div class="account-avatar">
              <img v-if="account.avatar" :src="proxyAvatar(account.avatar)" :alt="account.name">
              <img v-else :src="getDefaultAvatar(account.name)" :alt="account.name">
            </div>
            <div class="account-info">
              <div class="account-name" :title="account.name">{{ account.name }}</div>
              <div class="account-meta">
                <span class="account-platform"><img v-if="platformLogoOf(account)" :src="platformLogoOf(account)" alt="" />{{ account.platform }}</span>
                <span v-if="account.status !== '正常'" class="account-status">{{ account.status || '状态未知' }}</span>
                <span
                  v-for="tag in account.tags || []"
                  :key="tag.id"
                  class="account-tag-pill"
                >{{ tag.name }}</span>
              </div>
            </div>
            <div v-if="tempSelectedAccounts.includes(account.id)" class="account-check">
              <el-icon><Check /></el-icon>
            </div>
          </div>
          <div v-if="filteredAccounts.length === 0" class="empty-hint">暂无可选账号</div>
        </div>
      </div>

      <!-- 右:标签筛选 -->
      <div class="account-section tag-section">
        <div class="account-section-header">
          <span class="account-section-title">标签筛选</span>
          <span class="account-section-count">已选 {{ selectedTagIds.size }}</span>
          <el-button
            size="small"
            link
            type="primary"
            class="ml-auto"
            :disabled="selectedTagIds.size === 0"
            @click="clearAllTags"
          >全不选</el-button>
        </div>

        <div v-if="accountStore.allTags.length > 0" class="tag-search">
          <el-input
            v-model="tagKeyword"
            size="default"
            placeholder="搜索标签..."
            clearable
          />
        </div>

        <div class="tag-list">
          <div
            v-for="tag in filteredTags"
            :key="tag.id"
            :class="['tag-chip', { selected: selectedTagIds.has(tag.id) }]"
            @click="toggleTag(tag.id)"
          >
            <el-icon v-if="selectedTagIds.has(tag.id)" class="tag-check"><Check /></el-icon>
            <span>{{ tag.name }}</span>
          </div>
          <div v-if="accountStore.allTags.length === 0" class="empty-hint">暂无标签</div>
          <div v-else-if="filteredTags.length === 0" class="empty-hint">没有匹配的标签</div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <span class="selected-count">已选择 {{ tempSelectedAccounts.length }} 个账号</span>
        <div class="dialog-footer-btns">
          <el-button @click="$emit('update:modelValue', false)">取消</el-button>
          <el-button type="primary" @click="confirmSelection">确认设置</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { Check } from '@/icons'
import { useAccountStore } from '@/stores/account'
import { useAppStore } from '@/stores/app'
import { accountApi } from '@/api/account'
import { getDefaultAvatar, proxyAvatar } from '@/utils/avatar'

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  platforms: { type: Array, required: true },
  publishAccountIds: { type: Set, required: true },
})

const emit = defineEmits(['update:modelValue', 'confirm'])

const accountStore = useAccountStore()
const appStore = useAppStore()

const selectedPlatformNames = ref(new Set())
const selectedTagIds = ref(new Set())
const tempSelectedAccounts = ref([])
const tagKeyword = ref('')

const isPlatformKeyDisabled = (key) => appStore.isPlatformDisabled(key)

const filteredAccounts = computed(() => {
  let list = accountStore.accounts
  // 只显示 props.platforms 里有的渠道账号（图集发布只显示支持的渠道）
  const allowedPlatformNames = new Set(props.platforms.map(p => p.name))
  list = list.filter(a => allowedPlatformNames.has(a.platform))
  list = list.filter(a => !isPlatformKeyDisabled(platformKeyOf(a)))
  if (selectedPlatformNames.value.size > 0) {
    list = list.filter(a => selectedPlatformNames.value.has(a.platform))
  }
  if (selectedTagIds.value.size > 0) {
    list = list.filter(a => a.tags?.some(t => selectedTagIds.value.has(t.id)))
  }
  return list
})

const validFilteredAccounts = computed(() =>
  filteredAccounts.value.filter(a => a.status === '正常')
)

const filteredTags = computed(() => {
  const all = accountStore.allTags
  if (!tagKeyword.value.trim()) return all
  const kw = tagKeyword.value.trim().toLowerCase()
  return all.filter(t => t.name.toLowerCase().includes(kw))
})

const isAllSelected = computed(() => {
  const ids = validFilteredAccounts.value.map(a => a.id)
  if (ids.length === 0) return false
  return ids.every(id => tempSelectedAccounts.value.includes(id))
})

function platformLogoOf(account) {
  return props.platforms.find(p => p.name === account.platform)?.logo || ''
}

function platformKeyOf(account) {
  const entry = props.platforms.find(p => p.name === account.platform)
  return entry?.key || ''
}

function togglePlatform(name) {
  const next = new Set(selectedPlatformNames.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  selectedPlatformNames.value = next
}

function toggleAccount(id) {
  if (tempSelectedAccounts.value.includes(id)) {
    tempSelectedAccounts.value = tempSelectedAccounts.value.filter(x => x !== id)
  } else {
    tempSelectedAccounts.value = [...tempSelectedAccounts.value, id]
  }
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    const visibleIds = new Set(validFilteredAccounts.value.map(a => a.id))
    tempSelectedAccounts.value = tempSelectedAccounts.value.filter(id => !visibleIds.has(id))
  } else {
    const visibleIds = validFilteredAccounts.value.map(a => a.id)
    const merged = new Set([...tempSelectedAccounts.value, ...visibleIds])
    tempSelectedAccounts.value = [...merged]
  }
}

function toggleTag(tagId) {
  const next = new Set(selectedTagIds.value)
  if (next.has(tagId)) next.delete(tagId)
  else next.add(tagId)
  selectedTagIds.value = next
}

function clearAllTags() {
  selectedTagIds.value = new Set()
}

function confirmSelection() {
  emit('confirm', [...tempSelectedAccounts.value])
  emit('update:modelValue', false)
}

watch(() => props.modelValue, async (visible) => {
  if (visible) {
    tempSelectedAccounts.value = [...props.publishAccountIds]
    selectedPlatformNames.value = new Set()
    selectedTagIds.value = new Set()
    tagKeyword.value = ''
    if (accountStore.accounts.length === 0) {
      try {
        const res = await accountApi.getAccounts()
        if (res.code === 200 && res.data) {
          accountStore.setAccounts(res.data)
        }
      } catch (e) {
        console.error('加载账号失败:', e)
      }
    }
  }
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables.scss' as *;

.account-select-dialog {
  background: #fff;
  border-radius: 20px;

  .account-dialog-body {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr) 210px;
    gap: 16px;
    height: min(560px, calc(100dvh - 210px));
    min-height: 240px;
  }
  .account-section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: #fff;
    border: 1px solid #e9ebef;
    border-radius: 16px;
    overflow: hidden;
  }
  .account-section-header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 14px;
    min-height: 56px;
    box-sizing: border-box;
    border-bottom: 1px solid #eef0f3;
    background: #fafbfc;
    flex-shrink: 0;
  }
  .account-section-title { font-size: 14px; font-weight: 600; color: $text-primary; }
  .account-section-count { font-size: 12px; color: $brand-start; padding: 3px 8px; background: #edf3ff; border-radius: 20px; white-space: nowrap; }
  .ml-auto { margin-left: auto; }
  .select-all-button {
    color: $brand-start;
    background: #fff;
    border-color: #dce5f8;
    border-radius: 8px;
    &:hover:not(:disabled) { background: #edf3ff; border-color: $brand-start; }
  }
  .platform-list { flex: 1; overflow-y: auto; padding: 8px; }
  .platform-item {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    padding: 8px 12px;
    box-sizing: border-box;
    border-radius: 10px;
    cursor: pointer;
    transition: background 160ms ease;
    &:hover { background: #f5f6f8; }
    &.active { background: #edf3ff; }
    :deep(.el-checkbox) { margin-right: 0; }
  }
  .platform-badge {
    width: 32px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: $brand-start;
    font-size: 16px;
    font-weight: 600;
    background: transparent;
  }
  .platform-badge-img { width: 32px; height: 32px; object-fit: contain; }
  .platform-name { font-size: 15px; font-weight: 500; color: $text-primary; }
  .account-grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    padding: 14px;
    overflow-y: auto;
    align-content: start;
  }
  .account-card {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 82px;
    box-sizing: border-box;
    padding: 14px 24px 14px 12px;
    background: #fff;
    border: 1px solid #e7e9ee;
    border-radius: 12px;
    cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease;
    &:hover:not(.disabled) { background: #f7faff; border-color: #a7c1fb; }
    &.selected { background: #eff5ff; border-color: $brand-start; }
    &.disabled { background: #fafafa; cursor: not-allowed; }
    &.disabled .account-name { color: $text-secondary; }
  }
  .account-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #f5f6f8;
    flex-shrink: 0;
    overflow: hidden;
    img { width: 100%; height: 100%; object-fit: cover; }
  }
  .account-info { flex: 1; min-width: 0; }
  .account-name { font-size: 15px; font-weight: 600; color: $text-primary; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .account-meta { display: flex; align-items: center; gap: 6px; margin-top: 7px; flex-wrap: wrap; }
  .account-platform { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: $text-secondary; }
  .account-platform img { width: 18px; height: 18px; object-fit: contain; }
  .account-status { color: $text-muted; font-size: 11px; }
  .account-tag-pill { padding: 2px 6px; border-radius: 5px; background: #edf3ff; color: $brand-start; font-size: 11px; }
  .account-check { position: absolute; top: 8px; right: 8px; width: 18px; height: 18px; border-radius: 50%; background: $brand-start; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 12px; }
  .tag-search {
    padding: 14px 12px 4px;
    :deep(.el-input__wrapper) { background: #fff; box-shadow: 0 0 0 1px #e5e7eb inset; border-radius: 10px; padding: 4px 12px; }
    :deep(.el-input__wrapper.is-focus) { box-shadow: 0 0 0 1px $brand-start inset; }
  }
  .tag-list { flex: 1; padding: 12px; overflow-y: auto; display: flex; flex-wrap: wrap; gap: 8px; align-content: start; }
  .tag-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 7px 12px;
    border: 1px solid #e5e7eb;
    border-radius: 20px;
    font-size: 13px;
    color: $text-secondary;
    background: #f7f8fa;
    cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease;
    &:hover { border-color: #a7c1fb; color: $brand-start; }
    &.selected { background: #edf3ff; border-color: $brand-start; color: $brand-start; }
  }
  .empty-hint { grid-column: 1 / -1; width: 100%; text-align: center; padding: 32px 0; color: $text-muted; font-size: 13px; }
  .dialog-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 8px; }
  .selected-count { font-size: 14px; color: $text-secondary; }
  .dialog-footer-btns { display: flex; gap: 10px; :deep(.el-button) { margin: 0; border-radius: 10px; min-height: 36px; } }
  @media (max-width: 1050px) {
    .account-dialog-body { grid-template-columns: 190px minmax(0, 1fr) 170px; gap: 12px; }
    .account-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 760px) {
    .account-dialog-body { grid-template-columns: 150px minmax(0, 1fr); height: min(640px, calc(100dvh - 200px)); grid-template-rows: minmax(0, 1fr) auto; }
    .tag-section { grid-column: 1 / -1; max-height: 160px; }
    .platform-item { padding: 8px; gap: 6px; }
    .platform-name { font-size: 14px; }
    .platform-badge, .platform-badge-img { width: 26px; height: 26px; }
    .account-grid { padding: 8px; }
    .account-card { padding: 12px 22px 12px 8px; gap: 8px; }
    .account-avatar { width: 32px; height: 32px; }
    .account-name { font-size: 14px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .platform-item, .account-card, .tag-chip { transition: none; }
  }
}
</style>
