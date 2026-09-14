<template>
  <div class="creator-layout" :class="{ collapsed: sidebarCollapsed }">
    <header class="creator-header">
      <router-link class="brand" to="/"><img class="brand-mark" src="/brand-mark.svg" :alt="APP_NAME" /><strong class="brand-wordmark">{{ APP_NAME }}</strong><span class="brand-caption">创作服务平台</span></router-link>
      <router-link class="workspace-link" to="/account-management"><el-icon><User /></el-icon><span>我的账号</span><el-icon><ArrowRight /></el-icon></router-link>
    </header>
    <aside class="creator-sidebar">
      <router-link to="/publish-center" class="create-button"><el-icon><Feather /></el-icon><span>发布作品</span></router-link>
      <nav aria-label="主导航"><router-link v-for="item in navItems" :key="item.path" :to="item.path" :title="item.title" :class="{ selected: route.path === item.path }"><el-icon><component :is="item.icon" /></el-icon><span>{{ item.title }}</span></router-link></nav>
      <div class="sidebar-footer">
        <router-link to="/settings"><el-icon><Setting /></el-icon><span>系统设置</span></router-link>
        <button @click="sidebarCollapsed = !sidebarCollapsed" :aria-expanded="!sidebarCollapsed" aria-label="展开或收起侧栏"><el-icon><component :is="sidebarCollapsed ? Expand : Fold" /></el-icon><span>收起侧栏</span></button>
      </div>
    </aside>
    <main class="creator-content"><router-view v-slot="{ Component }"><component :is="Component" :key="route.path" /></router-view></main>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { Feather } from '@lucide/vue'
import { APP_NAME } from '@/config/app'
import { useRoute } from 'vue-router'
import { HomeFilled, User, Picture, Upload, Clock, Setting, Expand, Fold, Document, ArrowRight } from '@/icons'
const route = useRoute()
const sidebarCollapsed = ref(false)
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
.workspace-link { display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: 14px; }
.creator-sidebar { position: fixed; top: 56px; bottom: 0; left: 0; width: var(--sidebar-width); padding: 12px 20px 20px; display: flex; flex-direction: column; overflow-y: auto; }
.create-button { display: flex; align-items: center; justify-content: center; gap: 10px; background: #2563eb; color: white; border-radius: 24px; min-height: 46px; font-weight: 600; margin-bottom: 22px; }
.create-button:hover { background: #1d4ed8; }
.create-button .el-icon { font-size: 22px; }
.creator-sidebar nav { display: flex; flex-direction: column; gap: 5px; }
.creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button { display: flex; align-items: center; gap: 14px; min-height: 44px; padding: 0 16px; border-radius: 10px; color: var(--text-secondary); font-size: 14px; white-space: nowrap; }
.creator-sidebar .el-icon { font-size: 20px; flex-shrink: 0; }
.creator-sidebar nav a:hover, .sidebar-footer a:hover, .sidebar-footer button:hover { background: #eceef1; color: var(--text-primary); }
.creator-sidebar nav a.selected { background: #eaeaea; color: #171717; font-weight: 600; }
.sidebar-footer { margin-top: auto; padding-top: 24px; }
.sidebar-footer button { width: 100%; border: 0; background: none; cursor: pointer; text-align: left; }
.creator-content { margin-left: var(--sidebar-width); padding: 68px 28px 28px 4px; min-width: 0; }
.collapsed .creator-sidebar { padding-inline: 12px; }
.collapsed .creator-sidebar span:not(.el-icon), .collapsed .creator-sidebar a > span:not(.el-icon), .collapsed .sidebar-footer button > span:not(.el-icon) { display: none; }
.collapsed .creator-sidebar nav a, .collapsed .sidebar-footer a, .collapsed .sidebar-footer button { justify-content: center; padding: 0; }
@media(max-width: 900px) { .creator-layout { --sidebar-width: 80px; } .creator-sidebar { padding-inline: 12px; } .creator-sidebar a > span:not(.el-icon), .sidebar-footer button > span:not(.el-icon) { display: none; } .creator-sidebar nav a, .sidebar-footer a, .sidebar-footer button { justify-content: center; padding: 0; } .creator-content { padding-right: 16px; } }
@media(max-width: 560px) { .brand-caption, .workspace-link span { display: none; } .creator-header { padding: 0 16px; } .brand { font-size: 18px; gap: 8px; } .brand-wordmark { font-size: 17px; letter-spacing: 0; } }
</style>
