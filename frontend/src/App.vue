<template>
  <div class="creator-layout" :class="{ collapsed: sidebarCollapsed }">
    <header class="creator-header">
      <router-link class="brand" to="/"><img class="brand-mark" src="/brand-mark.svg" :alt="APP_NAME" /><strong class="brand-wordmark">{{ APP_NAME }}</strong><span class="brand-caption">创作服务平台</span></router-link>
      <router-link v-if="distributionCount" class="distribution-resume" to="/publish-center?distribution=1">返回分发 · {{ distributionCount }} 个任务</router-link>
      <router-link class="workspace-link" to="/account-management"><el-icon><User /></el-icon><span>我的账号</span><el-icon><ArrowRight /></el-icon></router-link>
    </header>
    <aside class="creator-sidebar">
      <router-link to="/publish-center" class="create-button" aria-label="发布作品">
        <svg class="publish-camera" width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <g class="camera-reel"><circle cx="10" cy="8" r="4.5" /><path d="M10 5.8v4.4M7.8 8h4.4" stroke-width="1.3" /></g>
          <g class="camera-reel camera-reel-second"><circle cx="20" cy="8" r="4.5" /><path d="M20 5.8v4.4M17.8 8h4.4" stroke-width="1.3" /></g>
          <rect x="4" y="14" width="19" height="13" rx="3" fill="currentColor" fill-opacity=".12" />
          <path class="camera-lens" d="m23 18 5-3v11l-5-3" fill="currentColor" fill-opacity=".2" />
          <path d="M8 23h5" opacity=".7" />
          <circle class="camera-record" cx="18" cy="18.5" r="1.5" fill="currentColor" stroke="none" />
        </svg>
        <span>发布作品</span>
      </router-link>
      <nav aria-label="主导航"><router-link v-for="item in navItems" :key="item.path" :to="item.path" :title="item.title" :class="{ selected: route.path === item.path }"><el-icon><component :is="item.icon" /></el-icon><span>{{ item.title }}</span></router-link></nav>
      <div class="sidebar-footer">
        <router-link to="/settings"><el-icon><Setting /></el-icon><span>系统设置</span></router-link>
        <button @click="sidebarCollapsed = !sidebarCollapsed" :aria-expanded="!sidebarCollapsed" aria-label="展开或收起侧栏"><el-icon><component :is="sidebarCollapsed ? Expand : Fold" /></el-icon><span>收起侧栏</span></button>
      </div>
    </aside>
    <main class="creator-content"><router-view v-slot="{ Component }"><div :key="route.path" class="route-page"><component :is="Component" /></div></router-view></main>
  </div>
</template>
<script setup>
import { ref, provide, onMounted, onBeforeUnmount } from 'vue'
import { APP_NAME } from '@/config/app'
import { useRoute } from 'vue-router'
import { HomeFilled, User, Picture, Upload, Clock, Setting, Expand, Fold, Document, ArrowRight } from '@/icons'
const route = useRoute()
const sidebarCollapsed = ref(false)
const distributionCount = ref(0)
let unsubscribeDistribution
onMounted(async () => {
  if (!window.creatorDesktop) return
  const update = tasks => { distributionCount.value = tasks.length }
  unsubscribeDistribution = window.creatorDesktop.onChange(update)
  try { update(await window.creatorDesktop.list()) } catch { /* Desktop may be closing. */ }
})
onBeforeUnmount(() => unsubscribeDistribution?.())
provide('enterDistribution', () => {
  const previous = sidebarCollapsed.value
  sidebarCollapsed.value = true
  return () => { sidebarCollapsed.value = previous }
})
const navItems = [
  { path: '/', icon: HomeFilled, title: '首页' },
  { path: '/account-management', icon: User, title: '账号管理' },
  { path: '/material-management', icon: Picture, title: '素材管理' },
  { path: '/publish-center', icon: Upload, title: '视频发布' },
  { path: '/image-publish', icon: Picture, title: '图集发布' },
  { path: '/drafts', icon: Document, title: '草稿箱' },
  { path: '/publish-history', icon: Clock, title: '发布历史' },
]

</script>
<style scoped>
.creator-layout { --sidebar-width: 220px; min-height: 100dvh; background: var(--bg-base); }
.creator-layout.collapsed { --sidebar-width: 80px; }
.creator-header { height: 56px; position: fixed; inset: 0 0 auto; z-index: 30; display: flex; align-items: center; justify-content: space-between; padding: 0 32px; background: var(--bg-base); }
.brand { display: flex; align-items: center; gap: 12px; color: var(--text-primary); font-size: 21px; }
.brand-wordmark { font-family: var(--font-family); font-size: 17px; font-weight: 800; letter-spacing: 0; line-height: 1.2; white-space: nowrap; }
.brand-mark { display: block; width: 40px; height: 40px; object-fit: contain; flex-shrink: 0; }
.brand-caption { border-left: 1px solid var(--border); padding-left: 16px; margin-left: 4px; font-size: 17px; font-weight: 600; }
.distribution-resume { margin-left:auto; margin-right:24px; padding:7px 12px; border:1px solid #b9cefb; border-radius:8px; color:#2563eb; background:#edf4ff; font-size:12px; white-space:nowrap; }
.workspace-link { display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: 14px; }
.creator-sidebar { position: fixed; top: 56px; bottom: 0; left: 0; width: var(--sidebar-width); padding: 12px 20px 20px; display: flex; flex-direction: column; overflow-y: auto; overflow-x: hidden; transition: width .28s cubic-bezier(.22, 1, .36, 1), padding .28s ease; }
.create-button { display: flex; align-items: center; justify-content: center; gap: 10px; background: #2563eb; color: white; border-radius: 24px; min-height: 46px; font-weight: 800; margin-bottom: 22px; }
.create-button:hover { background: #1d4ed8; }
.create-button > span { white-space: nowrap; font-family: var(--font-family); font-size: 15px; font-weight: 900; letter-spacing: .5px; -webkit-text-stroke: .3px currentColor; }
.publish-camera { flex-shrink: 0; overflow: visible; }
.camera-reel { transform-box: fill-box; transform-origin: center; }
.create-button:is(:hover, :focus-visible) .camera-reel { animation: camera-roll 1.8s linear infinite; }
.create-button:is(:hover, :focus-visible) .camera-reel-second { animation-direction: reverse; }
.create-button:is(:hover, :focus-visible) .camera-record { animation: camera-recording 1.2s ease-in-out infinite; }
.create-button:is(:hover, :focus-visible) .camera-lens { animation: camera-light 1.8s ease-in-out infinite; }
@keyframes camera-roll { to { transform: rotate(360deg); } }
@keyframes camera-recording { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
@keyframes camera-light { 0%, 100% { fill-opacity: .2; } 50% { fill-opacity: .55; } }
@media(prefers-reduced-motion: reduce) {
  .create-button:is(:hover, :focus-visible) .camera-reel,
  .create-button:is(:hover, :focus-visible) .camera-record,
  .create-button:is(:hover, :focus-visible) .camera-lens { animation: none; }
}
.creator-sidebar nav { display: flex; flex-direction: column; gap: 5px; }
.creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button { display: flex; align-items: center; gap: 14px; min-height: 44px; padding: 0 16px; border-radius: 10px; color: var(--text-secondary); font-size: 14px; white-space: nowrap; }
.creator-sidebar .el-icon { font-size: 20px; flex-shrink: 0; }
.creator-sidebar nav a:hover, .sidebar-footer a:hover, .sidebar-footer button:hover { background: #eceef1; color: var(--text-primary); }
.creator-sidebar nav a.selected { background: #eaeaea; color: #171717; font-weight: 600; }
.sidebar-footer { margin-top: auto; padding-top: 24px; }
.sidebar-footer button { width: 100%; border: 0; background: none; cursor: pointer; text-align: left; }
.creator-content { margin-left: var(--sidebar-width); padding: 68px 28px 28px 4px; min-width: 0; transition: margin-left .28s cubic-bezier(.22, 1, .36, 1); }
.collapsed .creator-sidebar { padding-inline: 12px; }
.creator-sidebar a > span:not(.el-icon), .sidebar-footer button > span:not(.el-icon) { overflow: hidden; max-width: 150px; opacity: 1; transition: max-width .28s ease, opacity .16s ease; }
.collapsed .creator-sidebar a > span:not(.el-icon), .collapsed .sidebar-footer button > span:not(.el-icon) { max-width: 0; opacity: 0; }
.collapsed .creator-sidebar a, .collapsed .sidebar-footer button { gap: 0; }
.creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button, .create-button { transition: padding .28s ease, gap .28s ease, background-color .18s ease; }
.collapsed .creator-sidebar nav a, .collapsed .sidebar-footer a, .collapsed .sidebar-footer button { justify-content: center; padding: 0; }
@media(max-width: 900px) { .creator-layout { --sidebar-width: 80px; } .creator-sidebar { padding-inline: 12px; } .creator-sidebar a > span:not(.el-icon), .sidebar-footer button > span:not(.el-icon) { display: none; } .creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button { justify-content: center; padding: 0; } .creator-content { padding-right: 16px; } }
/* Compact navigation keeps the publishing shortcut square. */
.collapsed .create-button { width: 48px; height: 48px; min-height: 48px; flex-shrink: 0; align-self: center; border-radius: 12px; gap: 0; }
@media(max-width: 900px) { .creator-sidebar .create-button { width: 48px; height: 48px; min-height: 48px; flex-shrink: 0; align-self: center; border-radius: 12px; gap: 0; } }
@media(max-width: 600px) {
  .creator-layout .creator-sidebar { padding-inline: 6px; }
  .creator-layout .creator-sidebar .create-button { width: 44px; height: 44px; min-height: 44px; }
}
@media(max-width: 560px) { .brand-caption, .workspace-link span { display: none; } .creator-header { padding: 0 16px; } .brand { font-size: 18px; gap: 8px; } .brand-wordmark { font-size: 17px; letter-spacing: 0; } }
</style>

<style>
@media (max-width: 600px) {
  .creator-layout, .creator-layout.collapsed { --sidebar-width: 56px; }
  .creator-header { padding: 0 12px; gap: 12px; }
  .brand { min-width: 0; gap: 8px; }
  .brand-mark { width: 30px; height: 30px; }
  .brand-wordmark { font-size: 15px; }
  .brand-caption, .workspace-link > span { display: none; }
  .creator-sidebar { padding: 12px 6px; }
  .creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button { min-height: 44px; }
  .creator-content { padding: 68px 10px 16px 6px; }
  .create-button { min-height: 44px; border-radius: 12px; margin-bottom: 14px; }
  .el-dialog { max-width: calc(100vw - 24px); }
}
</style>
