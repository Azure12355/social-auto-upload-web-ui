<template>
  <section class="workspace-overview" aria-label="跨平台账号总览">
    <header><h2>创作总览</h2><span class="snapshot-label">全部账号 · 最近同步数据</span></header>
    <div class="summary-grid">
      <div><div class="metric-heading"><ContactRound class="metric-icon" :size="18" aria-hidden="true" /><span>账号总数</span></div><strong><AnimatedNumber :value="summary.accounts" /></strong></div>
      <div><div class="metric-heading"><Layers class="metric-icon" :size="18" aria-hidden="true" /><span>接入平台</span></div><strong><AnimatedNumber :value="summary.platforms" /></strong></div>
      <div v-for="item in dimensions" :key="item.key"><div class="metric-heading"><component :is="metricIcons[item.key]" class="metric-icon" :size="18" aria-hidden="true" /><span>{{ item.title }}</span></div><strong><AnimatedNumber :value="summary.totals[item.key].known ? summary.totals[item.key].total : null" /></strong><small>{{ summary.totals[item.key].known }}/{{ summary.accounts }} 个账号有数据</small></div>
    </div>
    <div class="distribution" aria-label="平台分布图表">
      <div class="distribution-heading">
        <div class="chart-controls">
          <div class="dimension-tabs" aria-label="图表统计维度"><button v-for="item in dimensions" :key="item.key" :aria-pressed="dimension === item.key" @click="dimension = item.key">{{ item.label }}</button></div>
          <el-popover placement="bottom-end" :width="220" trigger="click">
            <template #reference><button class="filter-button"><ListFilter :size="14" />平台 {{ rows.length }}/{{ summary.platforms }}</button></template>
            <div class="filter-heading"><strong>筛选平台</strong><button @click="excluded = []">全选</button></div>
            <div class="filter-options"><label v-for="group in summary.groups" :key="group.type"><input type="checkbox" :checked="!excluded.includes(group.type)" @change="togglePlatform(group.type)" />{{ group.name }}</label></div>
            <p class="filter-note">仅影响图表，左侧仍汇总全部账号</p>
          </el-popover>
        </div>
      </div>
      <div class="chart-body">
        <div class="donut" :style="{ background: donutBackground }" role="img" :aria-label="chartDescription">
          <div class="donut-center"><strong><AnimatedNumber :value="chartTotal.known ? chartTotal.total : null" /></strong><span>所选{{ currentDimension.label }}合计</span></div>
        </div>
        <div v-if="rows.length" class="chart-legend">
          <div v-for="row in rows" :key="row.type" class="platform-row">
            <span class="legend-dot" :style="{ background: platformColor(row.type) }" aria-hidden="true"></span>
            <span class="platform-name">{{ row.name }}<small>{{ row.accounts }} 个账号</small></span>
            <strong>{{ display(row[dimension]) }}</strong><small class="share">{{ row[dimension].known && chartTotal.total > 0 ? share(row).toFixed(1) + '%' : '—' }}</small>
          </div>
        </div>
        <p v-else class="empty-chart">{{ summary.platforms ? '未选择平台，请通过筛选添加。' : '添加账号后查看平台数据分布。' }}</p>
      </div>
    </div>
    <p class="scope-note">粉丝跨平台未去重；“—”表示未取得数据。点赞与“获赞与收藏”分开统计。</p>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import AnimatedNumber from './AnimatedNumber.vue'
import { ListFilter, ContactRound, Layers, UsersRound, Heart, BookmarkCheck } from '@lucide/vue'
import { getPlatformById } from '@/config/platforms'
import { summarizeAccounts } from '@/utils/accountOverview'
const props = defineProps({ accounts: { type: Array, default: () => [] } })
const metricIcons = { fans: UsersRound, likes: Heart, likesAndSaves: BookmarkCheck }
const dimension = ref('fans')
const excluded = ref([])
const dimensions = [{ key: 'fans', title: '全平台粉丝', label: '粉丝' }, { key: 'likes', title: '点赞合计', label: '点赞' }, { key: 'likesAndSaves', title: '获赞与收藏', label: '获赞与收藏' }]
const currentDimension = computed(() => dimensions.find(item => item.key === dimension.value))
const summary = computed(() => summarizeAccounts(props.accounts))
const rows = computed(() => summary.value.groups.filter(group => !excluded.value.includes(group.type)).sort((a, b) => b[dimension.value].total - a[dimension.value].total))
const chartTotal = computed(() => rows.value.reduce((sum, row) => ({ total: sum.total + row[dimension.value].total, known: sum.known + row[dimension.value].known }), { total: 0, known: 0 }))
const platformColor = type => getPlatformById(Number(type))?.color || '#2563eb'
const display = metric => metric.known ? metric.total.toLocaleString('zh-CN', { maximumFractionDigits: 0 }) : '—'
const share = row => chartTotal.value.total ? row[dimension.value].total / chartTotal.value.total * 100 : 0
const donutBackground = computed(() => {
  if (!chartTotal.value.total) return '#edf0f3'
  let start = 0
  const stops = rows.value.filter(row => row[dimension.value].total > 0).map(row => {
    const end = start + share(row)
    const stop = `${platformColor(row.type)} ${start}% ${end}%`
    start = end
    return stop
  })
  return `conic-gradient(${stops.join(', ')})`
})
const chartDescription = computed(() => `${currentDimension.value.label}平台分布：${rows.value.map(row => `${row.name} ${display(row[dimension.value])}`).join('，') || '未选择平台'}`)
function togglePlatform(type) {
  excluded.value = excluded.value.includes(type) ? excluded.value.filter(item => item !== type) : [...excluded.value, type]
}
</script>
<style scoped>
.workspace-overview { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) 310px; grid-template-areas: "heading chart" "metrics chart" "note chart"; column-gap: 20px; row-gap: 10px; min-width: 0; background: #fff; border: 1px solid var(--border-light); border-radius: 16px; padding: 16px 20px; }
header { grid-area: heading; display: flex; align-items: center; justify-content: space-between; gap: 10px; }h2 { font-size: 15px; font-weight: 700; }.snapshot-label { font-size: 10px; color: var(--text-muted); }
.summary-grid { grid-area: metrics; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; min-width: 0; }.summary-grid > div { display: flex; flex-direction: column; justify-content: center; gap: 4px; min-width: 0; min-height: 82px; border-radius: 10px; padding: 10px; border: 0; position: relative; overflow: hidden; isolation: isolate; }
.summary-grid > div:nth-child(1) { background: #edf4ff; --metric-ink: #28528a; }.summary-grid > div:nth-child(2) { background: #f0edff; --metric-ink: #624197; }.summary-grid > div:nth-child(3) { background: #eaf8f1; --metric-ink: #216b50; }.summary-grid > div:nth-child(4) { background: #fff3e7; --metric-ink: #a25b25; }.summary-grid > div:nth-child(5) { background: #ffedf1; --metric-ink: #9c3e5b; }
.metric-heading { display: flex; align-items: center; gap: 6px; min-width: 0; }.metric-icon { color: var(--metric-ink); flex-shrink: 0; }
.summary-grid > div::before { content: ''; position: absolute; right: -18px; bottom: -24px; width: 66px; height: 66px; border: 9px solid var(--metric-ink); opacity: .055; border-radius: 50%; z-index: -1; pointer-events: none; }
.summary-grid > div::after { content: ''; position: absolute; right: 18px; bottom: 26px; width: 4px; height: 4px; border-radius: 50%; background: var(--metric-ink); opacity: .16; box-shadow: 8px -8px 0 -1px var(--metric-ink); z-index: -1; pointer-events: none; }
.summary-grid .metric-heading span { font-size: 11px; color: #555d68; }.summary-grid strong { font-size: 23px; font-weight: 800; color: #171717; line-height: 1.2; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }.summary-grid small { font-size: 9px; color: #737b85; }
.distribution { grid-area: chart; min-width: 0; padding-left: 18px; border-left: 1px solid var(--border-light); display: flex; flex-direction: column; justify-content: center; gap: 12px; }.chart-controls { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }.dimension-tabs { display: flex; gap: 2px; background: #f7f8fa; padding: 2px; border-radius: 6px; }.dimension-tabs button { font-size: 10px; color: var(--text-secondary); padding: 4px 7px; border-radius: 4px; }.dimension-tabs button[aria-pressed="true"] { background: #fff; color: #171717; box-shadow: 0 1px 3px #0000000d; }.filter-button { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; color: var(--text-secondary); border: 1px solid var(--border-light); border-radius: 6px; padding: 5px 6px; white-space: nowrap; }
.chart-body { display: flex; align-items: center; gap: 12px; min-width: 0; }.donut { width: 86px; height: 86px; border-radius: 50%; padding: 9px; flex-shrink: 0; }.donut-center { border-radius: 50%; height: 100%; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4px; }.donut-center strong { color: #171717; font-size: 14px; font-weight: 800; max-width: 100%; overflow-wrap: anywhere; text-align: center; line-height: 1.1; }.donut-center > span { font-size: 8px; color: var(--text-muted); margin-top: 3px; text-align: center; }
.chart-legend { flex: 1; min-width: 0; display: grid; gap: 8px; max-height: 86px; overflow-y: auto; }.platform-row { display: grid; grid-template-columns: 6px minmax(0, 1fr) auto 36px; align-items: center; gap: 5px; }.legend-dot { width: 6px; height: 6px; border-radius: 50%; }.platform-name { font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.platform-name small { display: none; }.platform-row strong { color: #171717; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }.share { font-size: 9px; color: var(--text-muted); text-align: right; }.scope-note,.empty-chart { color: var(--text-muted); font-size: 10px; line-height: 1.5; }.scope-note { grid-area: note; }
.filter-heading { display: flex; justify-content: space-between; font-size: 12px; }.filter-heading button { color: #2563eb; font-size: 12px; }.filter-options { max-height: 220px; overflow-y: auto; margin: 10px 0; }.filter-options label { display: flex; align-items: center; gap: 8px; padding: 6px 0; cursor: pointer; font-size: 12px; }.filter-options input { accent-color: #2563eb; }.filter-note { font-size: 11px; color: var(--text-muted); }
@media(max-width: 1050px) { .workspace-overview { grid-template-columns: minmax(0, 1fr) 275px; column-gap: 12px; padding: 14px; }.distribution { padding-left: 12px; }.summary-grid { gap: 5px; }.summary-grid > div { padding: 8px 6px; }.summary-grid strong { font-size: 20px; }.snapshot-label { display: none; } }
@media(max-width: 850px) { .workspace-overview { grid-template-columns: minmax(0, 1fr); grid-template-areas: "heading" "metrics" "chart" "note"; }.distribution { border-left: 0; border-top: 1px solid var(--border-light); padding: 10px 0 0; }.summary-grid { overflow-x: auto; grid-template-columns: repeat(5, minmax(90px, 1fr)); }.chart-controls { justify-content: flex-start; }.chart-legend { max-height: 86px; }.platform-row { grid-template-columns: 6px minmax(0,1fr) auto 45px; } }
</style>
