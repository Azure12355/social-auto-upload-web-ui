<template>
  <div class="desktop-distribution">
    <aside class="distribution-rail" aria-label="分发账号与操作">
      <div class="distribution-heading"><h2>分发工作台</h2><span>{{ tasks.length }} 个账号任务</span></div>
      <div class="rail-toolbar">
      <div class="rail-controls" :class="`mode-${mode.tone}`">
      <div v-if="active" class="distribution-status" role="status">
        <span class="mode-badge"><component :is="mode.icon" :size="14" />{{ mode.label }}</span>
        <div class="status-copy"><strong :title="`${platform(active).name} · ${active.title}`">{{ platform(active).name }} · {{ active.title }}</strong><span :title="active.detail">{{ active.detail }}</span></div>
        <el-button v-if="(busy(active) && active.status !== 'opening') || active.status === 'failed'" :disabled="commandPending" type="primary" plain title="停止当前账号的自动填写，改为手动操作" @click="takeover"><Hand :size="14" />切换手动</el-button>
        <el-button v-if="['failed', 'manual', 'ready', 'login'].includes(active.status)" :disabled="commandPending" type="primary" plain title="重新上传并填写，平台页面内的手动修改可能丢失" @click="retry"><Zap :size="14" />重新自动填写</el-button>
      </div>
      <el-button v-if="active" :disabled="commandPending" title="仅刷新当前平台，不会重新上传；未保存内容可能丢失" @click="reload"><RotateCw :size="14" />刷新平台页面</el-button>
      <p v-if="active?.loading" class="page-loading"><Loader2 :size="12" class="spinning" />平台页面加载中</p>
      <p v-if="active?.warning" class="distribution-warning"><CircleAlert :size="14" />{{ active.warning }}</p>
      </div>
      <div class="distribution-actions">
        <el-button title="返回内容编辑，保留当前平台页面和分发任务" @click="leave"><ArrowLeft :size="15" />返回编辑</el-button>
        <el-button v-if="tasks.length" type="danger" plain title="停止本次任务并关闭所有内嵌平台页面" @click="finish"><Square :size="13" />结束分发</el-button>
      </div>
      </div>
      <nav v-if="tasks.length" class="distribution-tabs" aria-label="发布账号，可上下滚动" tabindex="0">
        <button v-for="task in tasks" :key="task.id" :class="{ active: activeId === task.id }" :aria-pressed="activeId === task.id" :title="`${platform(task).name} · ${task.account.name} · ${labels[task.status]}`" @click="activeId = task.id">
          <img :src="platform(task).logo" alt="" />
          <span class="account-label"><strong>{{ task.account.name }}</strong><small>{{ platform(task).name }} · {{ task.status === 'ready' && task.warning ? '需核对设置' : labels[task.status] || task.status }}</small></span>
          <Loader2 v-if="busy(task)" class="spinning" :size="14" /><CircleCheck v-else-if="task.status === 'ready' && !task.warning" :size="14" class="ready" /><CircleAlert v-else-if="['failed', 'login'].includes(task.status) || task.warning" :size="14" class="attention" /><Hand v-else-if="task.status === 'manual'" :size="14" class="manual" />
        </button>
      </nav>
    </aside>
    <div v-if="!desktop" class="distribution-empty">请使用 Electron 桌面版打开分发工作台。</div>
    <div v-else-if="!tasks.length" class="distribution-empty">还没有分发任务，请返回编辑页选择账号并点击一键分发。</div>
    <section v-else class="platform-frame" aria-label="内嵌创作者平台">
      <div class="platform-inset"><div ref="viewport" class="distribution-viewport"><Loader2 :size="28" class="spinning" /><p>正在准备内嵌页面…</p></div></div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, inject, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Loader2, CircleCheck, ArrowLeft, Square, Hand, Zap, CircleAlert, RotateCw } from '@lucide/vue'
import { platformList } from '@/config/platforms'
const enterDistribution = inject('enterDistribution', () => () => {})
let restoreSidebar
const desktop = window.creatorDesktop
const emit = defineEmits(['leave'])
const tasks = ref([])
const commandPending = ref(false)
const activeId = ref(null)
const viewport = ref(null)
const active = computed(() => tasks.value.find(task => task.id === activeId.value))
const labels = { opening: '打开中', queued: '等待填写', preparing: '准备中', uploading: '上传中', filling: '填写中', ready: '待你确认', login: '需要登录', failed: '需处理', manual: '手动编辑' }
const busy = task => ['opening', 'queued', 'preparing', 'uploading', 'filling'].includes(task.status)
const platform = task => platformList.find(item => Number(item.id) === task.account.platformId) || { name: '平台', logo: '' }
const mode = computed(() => {
  if (!active.value) return { label: '分发状态', tone: 'auto', icon: Zap }
  if (busy(active.value)) return { label: '自动分发', tone: 'auto', icon: Zap }
  if (active.value.status === 'failed') return { label: '自动分发中断', tone: 'attention', icon: CircleAlert }
  if (active.value.status === 'login') return { label: '等待扫码登录', tone: 'attention', icon: CircleAlert }
  return { label: active.value.status === 'ready' ? '手动确认发布' : '手动分发', tone: 'manual', icon: Hand }
})
let observer, unsubscribe, frame
let disposed = false
function replaceTasks(value) {
  tasks.value = value
  if (!value.some(task => task.id === activeId.value)) activeId.value = value.find(task => task.selected)?.id || value[0]?.id || null
  scheduleBounds()
}
function scheduleBounds() {
  clearTimeout(frame)
  frame = setTimeout(async () => {
    await nextTick()
    if (disposed || !desktop || !activeId.value || !viewport.value) return
    const { x, y, width, height } = viewport.value.getBoundingClientRect()
    desktop.show(activeId.value, { x, y, width, height }).catch(() => {})
  })
}
async function command(action) {
  if (commandPending.value) return
  commandPending.value = true
  try { await action(); scheduleBounds() } catch (e) { ElMessage.error(e.message) }
  finally { commandPending.value = false }
}
function takeover() { const id = activeId.value; return command(() => desktop.takeover(id)) }
function retry() { const id = activeId.value; return command(() => desktop.retry(id)) }
function reload() { const id = activeId.value; return command(() => desktop.reload(id)) }
function finish() { return command(async () => { if (await desktop.close()) emit('leave') }) }
function leave() { emit('leave') }
watch(activeId, scheduleBounds)
onMounted(async () => {
  restoreSidebar = enterDistribution()
  if (!desktop) return
  unsubscribe = desktop.onChange(replaceTasks)
  try {
    const value = await desktop.list()
    if (disposed) return
    replaceTasks(value)
  } catch (e) { ElMessage.error(e.message); return }
  await nextTick()
  if (disposed) return
  observer = new ResizeObserver(scheduleBounds)
  if (viewport.value) observer.observe(viewport.value)
  window.addEventListener('resize', scheduleBounds)
  window.addEventListener('scroll', scheduleBounds, true)
})
onBeforeUnmount(() => {
  disposed = true
  restoreSidebar?.()
  unsubscribe?.(); observer?.disconnect(); clearTimeout(frame)
  window.removeEventListener('resize', scheduleBounds)
  window.removeEventListener('scroll', scheduleBounds, true)
  desktop?.hide()
})
</script>

<style scoped>
.desktop-distribution { display:flex; gap:12px; height:calc(100vh - 96px); min-height:460px; min-width:0; }
.distribution-rail { display:flex; flex-direction:column; flex:0 0 194px; min-height:0; box-sizing:border-box; padding:12px; border:1px solid #e2e7ee; border-radius:12px; background:#fff; gap:12px; }
.distribution-heading { flex-shrink:0; }
h2 { font-size:16px; margin:0 0 5px; color:#1e293b; }
.distribution-heading>span { font-size:12px; color:#64748b; }
.distribution-tabs { display:flex; flex-direction:column; flex:1; min-height:0; gap:6px; overflow-y:auto; overflow-x:hidden; padding:2px 4px 2px 1px; scrollbar-width:thin; scrollbar-color:#a7b9d2 #f1f4f8; }
.distribution-tabs::-webkit-scrollbar { width:4px; }
.distribution-tabs::-webkit-scrollbar-track { background:#f1f4f8; border-radius:6px; }
.distribution-tabs::-webkit-scrollbar-thumb { background:#a7b9d2; border-radius:6px; }
.distribution-tabs button { display:flex; align-items:center; flex-shrink:0; width:100%; box-sizing:border-box; gap:7px; padding:10px 8px; border:1px solid #e2e7ee; background:#fff; border-radius:9px; text-align:left; cursor:pointer; color:#475569; }
.distribution-tabs button.active { background:#edf4ff; border-color:#8aafff; color:#1d4ed8; }
.distribution-tabs button:focus-visible { outline:2px solid #2563eb; outline-offset:1px; }
.distribution-tabs img { width:24px; height:24px; object-fit:contain; flex-shrink:0; }
.account-label { min-width:0; flex:1; }
.account-label strong,.account-label small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.account-label strong { font-size:12px; } .account-label small { font-size:11px; margin-top:4px; color:#64748b; }
.distribution-tabs svg { flex-shrink:0; }
.rail-toolbar { display:flex; flex-direction:column; flex:0 0 264px; height:264px; min-height:0; gap:10px; border-bottom:1px solid #edf0f4; padding-bottom:12px; box-sizing:border-box; }
.rail-controls { flex:1; min-height:0; overflow-y:auto; scrollbar-width:thin; }
.distribution-status { display:flex; flex-direction:column; align-items:stretch; gap:10px; }
.mode-badge { display:inline-flex; align-items:center; align-self:flex-start; gap:5px; font-size:11px; font-weight:600; color:#1d4ed8; background:#e3edff; border:1px solid #b9cefb; border-radius:6px; padding:6px 7px; }
.status-copy { display:flex; flex-direction:column; gap:5px; min-width:0; }
.status-copy strong { font-size:12px; line-height:1.5; color:#334155; overflow-wrap:anywhere; }
.status-copy>span { font-size:11px; line-height:1.6; color:#64748b; }
.mode-manual .mode-badge { color:#167347; background:#e7f6ed; border-color:#b9dfc8; }
.mode-attention .mode-badge { color:#a35b0b; background:#fff3df; border-color:#f1d5a4; }
.page-loading { display:flex; align-items:center; gap:5px; font-size:11px; color:#64748b; }
.distribution-warning { margin:8px 0 0; padding:8px; background:#fff7e9; color:#a35b0b; font-size:11px; line-height:1.6; border-radius:6px; }
.distribution-warning svg { vertical-align:middle; margin-right:4px; }
.distribution-actions { display:flex; flex-direction:column; gap:7px; flex-shrink:0; border-top:1px solid #edf0f4; padding-top:10px; }
.distribution-rail .el-button { width:100%; height:30px; padding:0 8px; font-size:12px; margin-left:0; }
.el-button :deep(span) { gap:5px; }
.platform-frame { display:flex; flex-direction:column; flex:1; min-width:0; min-height:0; border:1px solid #dce2eb; border-radius:12px; background:#fff; overflow:hidden; }
.platform-inset { display:flex; flex:1; min-width:0; min-height:0; padding:8px; background:var(--bg-base, #f7f8fa); }
.distribution-viewport { flex:1; min-width:0; min-height:0; background:white; display:flex; align-items:center; justify-content:center; flex-direction:column; color:#2563eb; }
.distribution-viewport p { color:#64748b; font-size:13px; }
.distribution-empty { flex:1; padding:80px 24px; text-align:center; background:white; border-radius:12px; color:#64748b; }
.ready { color:#16a34a; } .attention { color:#b77913; } .manual { color:#167347; }
.spinning { animation:spin 1s linear infinite; } @keyframes spin { to { transform:rotate(360deg); } }
@media(max-width:1100px) { .distribution-rail { flex-basis:178px; padding:10px; } .desktop-distribution { gap:8px; } }
@media(prefers-reduced-motion:reduce) { .spinning { animation:none; } }
</style>
