<template>
  <div class="publish-template" :style="{ '--publish-accent': accent }">
    <header class="template-nav">
      <nav aria-label="创作类型">
        <span class="active">上传视频</span>
        <router-link to="/image-publish">上传图文</router-link>
      </nav>
      <div class="nav-tools"><span class="platform-exclusive"><img v-if="platformLogo" :src="platformLogo" alt="" />{{ universal ? '多平台分发' : platformName + '专属发布' }}</span><button @click="$emit('advanced')">{{ universal ? '平台补充设置' : '多平台发布' }}</button><router-link to="/drafts"><Archive :size="18" />草稿箱</router-link></div>
    </header>

    <section v-if="!video && !upload" class="upload-stage">
      <div class="upload-drop" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDrop">
        <svg viewBox="0 0 160 110" class="upload-cloud" aria-hidden="true"><path fill="currentColor" d="M47 105C20 105 4 89 4 68c0-20 14-37 33-40C46 10 59 3 77 3c24 0 41 15 47 35 19 1 32 15 32 34 0 19-15 33-34 33H92V78h14c5 0 7-5 4-9L86 39c-3-4-8-4-11 0L51 69c-3 4-1 9 4 9h13v27Z" /></svg>
        <p>拖拽视频到此或点击上传</p>
        <button class="accent-button" @click="fileInput.click()">上传视频</button>
        <button class="library-button" @click="$emit('library')">从素材库选择</button>
      </div>
      <div class="upload-guidance"><div><strong>视频大小</strong><p>{{ universal ? '各平台大小与时长限制不同，发布前自动检查' : '支持时长 4 小时以内，最大 20 GB' }}</p></div><div><strong>视频格式</strong><p>支持常用视频格式<br>推荐使用 mp4、mov</p></div><div><strong>视频分辨率</strong><p>建议使用 1080P 或更高分辨率<br>保留作品的画面细节</p></div></div>
    </section>

    <div v-if="universal || video || upload" class="editor-layout">
      <div class="editor-sections">
        <section class="editor-section file-section">
          <header><h2>{{ video || upload ? '视频文件' : '分发账号' }}</h2><button v-if="!busy && (video || upload)" @click="$emit('remove')"><Trash2 :size="15" />移除视频</button></header>
          <div v-if="video || upload" class="file-progress" :class="`file-${uploadPhase}`">
            <div class="file-symbol" aria-hidden="true"><CircleCheck v-if="uploadPhase === 'success'" :size="25" /><CircleAlert v-else-if="uploadPhase === 'error'" :size="25" /><Upload v-else :size="25" /></div>
            <div class="file-content">
              <strong>{{ video?.name || upload?.name }}</strong>
              <p v-if="uploadPhase === 'error'" class="error">{{ upload?.error || '上传失败，请重新选择视频' }} <button @click="fileInput.click()">重新选择</button></p>
              <p v-else-if="uploadPhase === 'uploading'">上传中 {{ uploadPercent }}%<span v-if="upload?.speed">当前速度：{{ (upload.speed / 1048576).toFixed(1) }} MB/s</span></p>
              <p v-else-if="uploadPhase === 'pending'">等待上传</p>
              <p v-else>上传完成，可以继续编辑作品</p>
            </div>
            <span class="file-status" role="status" aria-live="polite"><CircleCheck v-if="uploadPhase === 'success'" :size="14" />{{ uploadPhase === 'success' ? '上传成功' : uploadPhase === 'error' ? '上传失败' : uploadPhase === 'pending' ? '等待中' : uploadPercent === 100 ? '处理中' : `${uploadPercent}%` }}</span>
            <div v-if="uploadPhase === 'uploading' || uploadPhase === 'pending'" class="upload-track" role="progressbar" aria-label="视频上传进度" :aria-valuenow="uploadPercent" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill" :style="{ width: `${uploadPercent}%` }" /></div>
          </div>
          <div class="account-choice"><span>发布账号</span><slot name="account" /></div>
        </section>

        <section class="editor-section">
          <header><h2>设置封面</h2><slot name="cover-ratios" /></header>
          <p class="section-description">选择适合的封面比例，点击下方卡片裁剪或上传图片</p>
          <slot name="cover" />
        </section>

        <section class="editor-section note-editor">
          <div class="note-title-row"><label for="note-title">标题</label><input id="note-title" v-model="form.title" aria-label="笔记标题" class="title-input" placeholder="填写标题会有更多赞哦" :maxlength="universal ? 100 : 20" /></div>
          <div class="note-description-row"><label for="note-description">描述</label><textarea id="note-description" ref="descriptionInput" v-model="form.description" aria-label="笔记正文" placeholder="输入正文描述，真诚有价值的分享予人温暖" :maxlength="universal ? 2000 : 1000" /></div>
          <div v-if="form.tags?.length" class="note-tags"><button v-for="(tag, index) in form.tags" :key="index" @click="form.tags.splice(index, 1)" :aria-label="`移除话题 ${tag}`">#{{ tag }} ×</button></div>
          <div class="editor-tools"><button @click="topicOpen = !topicOpen"><Hash :size="17" />话题</button><button @click="emojiOpen = !emojiOpen"><Smile :size="16" />表情</button><small>{{ form.description?.length || 0 }}/{{ universal ? 2000 : 1000 }}</small></div>
          <form v-if="topicOpen" class="topic-entry" @submit.prevent="addTopic"><input v-model="topic" aria-label="话题名称" placeholder="输入话题，按回车添加" /><button type="submit">添加</button></form>
          <div v-if="emojiOpen" class="emoji-picker"><button v-for="emoji in ['😊', '🌻', '✨', '💡', '🎬', '❤️']" :key="emoji" @click="insertEmoji(emoji)">{{ emoji }}</button></div>
        </section>

        <section v-if="!universal" class="editor-section">
          <header><h2>内容设置</h2><button @click="contentOpen = !contentOpen">{{ contentOpen ? '收起' : '展开' }}<ChevronDown :size="15" :class="{ rotated: contentOpen }" /></button></header>
          <div v-show="contentOpen" class="content-settings">
            <div v-if="!universal" class="setting-row"><Layers :size="21" /><div><strong>加入合集</strong><small>汇集系列视频，有利于连续性观看</small></div><slot name="collection" /></div>
            <slot name="declaration" />
            <template v-if="!universal"><h3>添加组件</h3>
            <div class="component-grid"><button v-for="item in extras" :key="item.label" disabled><component :is="item.icon" :size="17" />{{ item.label }}<small>暂未接入</small></button></div>
            <h3>关联活动</h3><div class="activity-empty">暂无已接入的活动 · 可在小红书创作服务平台设置</div></template>
          </div>
        </section>

        <section class="editor-section">
          <header><h2>更多设置</h2><button @click="moreOpen = !moreOpen">{{ moreOpen ? '收起' : '展开' }}<ChevronDown :size="15" :class="{ rotated: moreOpen }" /></button></header>
          <div v-show="moreOpen" class="more-settings"><div class="visibility-row"><Users :size="17" />公开可见</div><slot name="schedule" /></div>
        </section>
        <footer class="publish-footer"><button :disabled="busy || (!universal && !video)" @click="$emit('save')">暂存草稿</button><button class="accent-button" :disabled="busy || !video || !canPublish" @click="$emit('publish')">{{ submitting ? '提交中…' : publishLabel || (universal ? '一键分发' : '发布') }}</button></footer>
      </div>

      <aside class="preview-column">
        <div class="preview-tabs"><button :class="{ active: previewMode === 'note' }" @click="previewMode = 'note'">{{ universal ? '内容预览' : '笔记预览' }}</button><button :class="{ active: previewMode === 'cover' }" @click="previewMode = 'cover'">封面预览</button></div>
        <div class="preview-phone"><div class="phone-status"><span>9:41</span><span>▮▮▮ ▰</span></div><div class="phone-navigation"><ChevronLeft :size="20" /><Search :size="18" /></div><div class="preview-media" :class="{ empty: !video && !(previewMode === 'cover' && cover?.url) }"><img v-if="previewMode === 'cover' && cover?.url" :src="cover.url" alt="视频封面预览" /><video v-else-if="video" :key="video.url" :src="video.url" controls preload="metadata" /><span v-else>{{ busy ? '视频上传中' : '上传视频后预览' }}</span></div><div class="preview-copy"><strong>{{ accountName || '创作者' }}</strong><h4>{{ form.title || '笔记标题' }}</h4><p>{{ form.description || '你的正文将在这里显示' }}</p><span v-for="tag in form.tags || []" :key="tag">#{{ tag }} </span></div><div class="phone-bottom"><span>说点什么…</span><Heart :size="17" /><Star :size="17" /><MessageCircle :size="17" /></div></div>
        <small class="preview-hint">效果预览，实际展示以平台为准</small>
      </aside>
    </div>
    <input ref="fileInput" type="file" accept="video/*,.mp4,.mov,.mkv,.avi" hidden @change="chooseFile" />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { CircleCheck, CircleAlert, Upload, Archive, Trash2, Hash, Smile, ChevronDown, ChevronLeft, Search, Layers, MapPin, Users, MessageCircle, Tag, Route, Heart, Star } from '@lucide/vue'
const props = defineProps({
  form: { type: Object, required: true }, video: { type: Object, default: null }, cover: { type: Object, default: null },
  upload: { type: Object, default: null }, accountName: { type: String, default: '' }, canPublish: Boolean, submitting: Boolean,
  universal: Boolean, publishLabel: { type: String, default: '' },
  platformName: { type: String, default: '小红书' }, platformLogo: { type: String, default: '' },
  accent: { type: String, default: 'var(--publish-primary, #2563eb)' },
})
const emit = defineEmits(['upload', 'library', 'remove', 'save', 'publish', 'advanced'])
const fileInput = ref(null)
const descriptionInput = ref(null)
const dragging = ref(false)
const contentOpen = ref(true)
const moreOpen = ref(true)
const topicOpen = ref(false)
const emojiOpen = ref(false)
const topic = ref('')
const previewMode = ref('note')
const uploadPhase = computed(() => props.upload?.error || props.upload?.status === 'error' ? 'error' : ['uploading', 'pending'].includes(props.upload?.status) ? props.upload.status : props.video || props.upload?.status === 'success' ? 'success' : 'pending')
const uploadPercent = computed(() => Math.min(100, Math.max(0, Math.round(Number(props.upload?.percent) || 0))))
const busy = computed(() => props.submitting || props.upload?.status === 'uploading' || props.upload?.status === 'pending')
const extras = [{label:'添加地点',icon:MapPin},{label:'选择群聊',icon:Users},{label:'引用笔记',icon:MessageCircle},{label:'标记地点或标记朋友',icon:Tag},{label:'添加路线',icon:Route}]
function chooseFile(event) { const file = event.target.files?.[0]; if (file) emit('upload', file); event.target.value = '' }
function onDrop(event) { dragging.value = false; const file = event.dataTransfer.files[0]; if (file && !busy.value) emit('upload', file) }
function addTopic() { const value = topic.value.trim().replace(/^#/, ''); if (!value) return; if (!props.form.tags) props.form.tags = []; if (!props.form.tags.includes(value)) props.form.tags.push(value); topic.value = '' }
function insertEmoji(value) { props.form.description = ((props.form.description || '') + value).slice(0, props.universal ? 2000 : 1000); descriptionInput.value?.focus() }
</script>

<style scoped>
.publish-template {
  width:100%;
  min-width:0;
  color:#333;
  --publish-accent:var(--publish-primary, #2563eb);
  font-size:14px;
}
button, input, textarea {
  font:inherit;
}
button {
  cursor:pointer;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  border:0;
  background:transparent;
  color:inherit;
  transition:background .2s,opacity .2s;
}
button:disabled {
  cursor:not-allowed;
  opacity:.45;
}
button:focus-visible,a:focus-visible {
  outline:2px solid var(--publish-focus);
  outline-offset:3px;
}
button:not(:disabled):hover {
  filter:brightness(.96);
}
a {
  color:inherit;
  text-decoration:none;
}
.template-nav {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  padding:22px 28px;
  background:#fff;
  border-radius:var(--publish-card-radius);
}
.template-nav nav,.nav-tools {
  display:flex;
  align-items:center;
  gap:24px;
}
.template-nav nav>* {
  font-size:18px;
  font-weight:600;
  white-space:nowrap;
  color:#999;
}
.template-nav nav .active {
  padding:12px 22px;
  background:var(--publish-fill);
  color:var(--publish-primary);
  border-radius:var(--publish-control-radius);
}
.nav-tools {
  gap:16px;
  font-size:13px;
  white-space:nowrap;
}
.nav-tools a {
  display:flex;
  gap:8px;
  align-items:center;
  background:var(--publish-fill);
  border-radius:24px;
  padding:12px 18px;
}
.upload-stage {
  background:#fff;
  padding:28px 28px 32px;
  margin-top:20px;
  border-radius:var(--publish-card-radius);
}
.upload-drop {
  min-height:clamp(360px,58dvh,720px);
  border:1px solid transparent;
  background:var(--publish-fill);
  border-radius:var(--publish-card-radius);
  display:flex;
  align-items:center;
  justify-content:center;
  flex-direction:column;
  gap:14px;
}
.upload-drop.dragging {
  border-color:var(--publish-accent);
  background:var(--publish-primary-soft);
}
.upload-cloud {
  width:150px;
  color:#ddd;
}
.upload-drop p {
  font-size:16px;
  margin:6px 0;
}
.accent-button {
  background:var(--publish-accent);
  color:#fff;
  border-radius:var(--publish-control-radius);
  padding:13px 36px;
  font-weight:600;
}
.library-button {
  font-size:12px;
  color:#999;
  padding:4px;
}
.upload-guidance {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  padding:42px 0 12px;
}
.upload-guidance>div {
  padding:0 25px;
  text-align:center;
}
.upload-guidance>div+div {
  border-left:1px solid #f0f0f0;
}
.upload-guidance strong {
  font-weight:500;
}
.upload-guidance p {
  color:#999;
  font-size:13px;
  line-height:1.8;
  margin:10px 0 0;
}
.editor-layout {
  display:grid;
  grid-template-columns:minmax(0,1fr) 240px;
  gap:24px;
  padding-top:20px;
}
.editor-sections {
  min-width:0;
  display:flex;
  flex-direction:column;
  gap:14px;
}
.editor-section {
  background:#fff;
  border-radius:var(--publish-card-radius);
  padding:24px;
  min-width:0;
}
.editor-section header {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  margin-bottom:18px;
}
.editor-section h2 {
  font-size:16px;
  font-weight:600;
  margin:0;
}
.editor-section header button {
  font-size:13px;
  color:#999;
}
.file-progress {
  position:relative;
  display:flex;
  align-items:center;
  gap:14px;
  padding:18px 16px;
  overflow:hidden;
  border:1px solid #e2e9f5;
  border-radius:14px;
  background:#f7faff;
  transition:background .35s ease, border-color .35s ease;
}
.file-symbol { display:grid; place-items:center; flex-shrink:0; width:46px; height:46px; border-radius:13px; background:#e8f0ff; color:#2563eb; }
.file-uploading .file-symbol svg { animation:upload-float 1.8s ease-in-out infinite; }
.file-success { background:#f6fbf8; border-color:#dceee3; }
.file-success .file-symbol { color:#16834d; background:#e3f5ea; }
.file-success .file-symbol svg { animation:upload-arrive .4s ease-out; }
.file-error { background:#fff7f7; border-color:#f2d5da; }
.file-error .file-symbol { color:#c53d4e; background:#fbe7eb; }
.file-status { display:inline-flex; align-items:center; gap:5px; flex-shrink:0; color:#2563eb; font-size:12px; font-weight:600; font-variant-numeric:tabular-nums; }
.file-success .file-status { color:#16834d; }
.file-error .file-status { color:#c53d4e; }
.upload-track { position:absolute; height:3px; bottom:0; left:0; right:0; background:#e4ecfa; overflow:hidden; }
.progress-fill { height:100%; position:relative; background:#2563eb; transition:width .45s cubic-bezier(.22,1,.36,1); }
.progress-fill::after { content:''; position:absolute; inset:0; background:linear-gradient(100deg,transparent 20%,#b9d5ff 50%,transparent 80%); background-size:120px 100%; animation:upload-shine 1.6s linear infinite; }
.file-content { flex:1; min-width:0; overflow-wrap:anywhere; }
.file-content strong { font-size:13px; font-weight:600; color:#28364b; }
.file-content p { font-size:12px; color:#738096; margin:7px 0 0; display:flex; gap:6px 14px; flex-wrap:wrap; }
.file-content p.error { color:#c53d4e; }
@keyframes upload-float { 50% { transform:translateY(-3px); } }
@keyframes upload-shine { to { background-position:120px 0; } }
@keyframes upload-arrive { from { opacity:0; transform:scale(.7); } to { opacity:1; transform:scale(1); } }
@media (max-width:600px) { .file-progress { flex-wrap:wrap; gap:10px; } .file-content { flex-basis:calc(100% - 60px); } .file-status { margin-left:56px; } }
@media (prefers-reduced-motion:reduce) { .file-progress,.progress-fill { transition:none; } .file-symbol svg,.progress-fill::after { animation:none !important; } }
.account-choice {
  display:flex;
  align-items:center;
  gap:12px;
  margin-top:16px;
  font-size:13px;
}
.section-description {
  font-size:13px;
  color:#999;
  margin:-6px 0 20px;
  line-height:1.6;
}
.mock-switch {
  width:26px;
  height:15px;
  border-radius:var(--publish-control-radius);
  background:#ccc;
}
.note-title-row {
  display:flex;
  align-items:flex-start;
  gap:12px;
}
.note-title-row input {
  min-width:0;
  flex:1;
}
.note-title-row button {
  font-size:12px;
  white-space:nowrap;
  padding:6px 12px;
  border-radius:var(--publish-control-radius);
  background:var(--publish-fill);
}
.title-input {
  width:100%;
  border:0;
  outline:none;
  font-size:17px;
  color:#333;
  padding:0 0 18px;
  background:#fff;
}
.title-input::placeholder,textarea::placeholder {
  color:#aaa;
}
.note-editor textarea {
  width:100%;
  min-height:180px;
  resize:vertical;
  border:0;
  outline:none;
  color:#333;
  line-height:1.8;
  background:#fff;
}
.note-editor:focus-within {
  box-shadow:0 0 0 1px #dedede;
}
.editor-tools,.note-tags,.emoji-picker {
  display:flex;
  gap:10px;
  align-items:center;
  flex-wrap:wrap;
  margin-top:12px;
}
.editor-tools button,.note-tags button {
  padding:7px 12px;
  border-radius:var(--publish-control-radius);
  background:var(--publish-fill);
  color:#777;
}
.editor-tools small {
  margin-left:auto;
  color:#bbb;
}
.topic-entry {
  display:flex;
  gap:8px;
  margin-top:12px;
}
.topic-entry input {
  min-width:0;
  flex:1;
  padding:8px;
  border:1px solid #eee;
  border-radius:8px;
}
.emoji-picker button {
  font-size:22px;
}
.content-settings,.more-settings {
  display:flex;
  flex-direction:column;
  gap:14px;
}
.setting-row {
  display:flex;
  align-items:center;
  gap:12px;
  background:var(--publish-fill);
  border-radius:var(--publish-control-radius);
  padding:16px;
}
.setting-row>div {
  flex:1;
  min-width:0;
}
.setting-row strong {
  font-size:14px;
  font-weight:500;
}
.setting-row small {
  display:block;
  color:#999;
  font-size:11px;
  margin-top:5px;
}
.setting-row>span {
  color:#aaa;
  font-size:12px;
  white-space:nowrap;
}
.setting-row :deep(.remote-search-select) {
  max-width:190px;
}
.content-settings h3 {
  font-size:15px;
  font-weight:600;
  margin:14px 0 2px;
}
.component-grid {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
}
.component-grid button {
  justify-content:flex-start;
  text-align:left;
  padding:14px;
  background:var(--publish-fill);
  border-radius:var(--publish-control-radius);
  font-size:12px;
  opacity:.65;
}
.component-grid small {
  margin-left:auto;
  font-size:10px;
  white-space:nowrap;
}
.activity-empty {
  padding:22px;
  background:var(--publish-fill);
  border-radius:var(--publish-control-radius);
  color:#999;
  font-size:12px;
}
.visibility-row {
  display:flex;
  gap:10px;
  padding:14px;
  background:var(--publish-fill);
  border-radius:var(--publish-control-radius);
  max-width:300px;
}
.rotated {
  transform:rotate(180deg);
}
.publish-footer {
  display:flex;
  justify-content:center;
  gap:22px;
  padding:20px 0 32px;
}
.publish-footer>button {
  min-width:128px;
  border-radius:var(--publish-control-radius);
  padding:12px 24px;
  background:#fff;
}
.publish-footer>.accent-button {
  background:var(--publish-accent);
}
.preview-column {
  position:sticky;
  top:76px;
  align-self:start;
  min-width:0;
}
.preview-tabs {
  display:flex;
  background:#eee;
  padding:4px;
  border-radius:24px;
  margin-bottom:18px;
}
.preview-tabs button {
  border-radius:999px;
  flex:1;
  padding:8px 0;
  font-size:12px;
  color:#999;
  border-radius:999px;
}
.preview-tabs button.active {
  background:white;
  color:#333;
}
.preview-phone {
  border:4px solid #555;
  border-radius:30px;
  background:#080808;
  color:white;
  overflow:hidden;
  min-height:460px;
  display:flex;
  flex-direction:column;
}
.phone-status,.phone-navigation {
  display:flex;
  justify-content:space-between;
  padding:10px 17px;
  font-size:9px;
}
.phone-navigation {
  padding-top:3px;
}
.preview-media {
  flex-shrink:0;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:12px;
  color:#999;
}
.preview-media.empty { min-height:260px; }
.preview-media video,.preview-media img {
  display:block;
  width:100%;
  height:auto;
  object-fit:contain;
}
.preview-copy {
  padding:12px;
  font-size:10px;
}
.preview-copy h4 {
  margin:8px 0;
  font-size:12px;
}
.preview-copy p {
  line-height:1.6;
  display:-webkit-box;
  -webkit-line-clamp:2;
  -webkit-box-orient:vertical;
  overflow:hidden;
  margin:5px 0;
}
.phone-bottom {
  display:flex;
  align-items:center;
  gap:10px;
  padding:10px;
  margin-top:auto;
}
.phone-bottom>span {
  flex:1;
  font-size:9px;
  border-radius:var(--publish-control-radius);
  background:#222;
  padding:6px;
  color:#888;
}
.preview-hint {
  display:block;
  text-align:center;
  color:#aaa;
  font-size:11px;
  margin-top:12px;
}
@media(max-width:1100px) {
  .template-nav {
    padding:18px;
    flex-wrap:wrap;
  }
  .template-nav nav {
    gap:18px;
  }
  .template-nav nav>* {
    font-size:15px;
  }
  .editor-layout {
    grid-template-columns:minmax(0,1fr) 210px;
    gap:16px;
  }
  .editor-section {
    padding:20px;
  }
  .component-grid {
    grid-template-columns:minmax(0,1fr);
  }
}
@media(max-width:760px) {
  .editor-layout {
    grid-template-columns:minmax(0,1fr);
  }
  .preview-column {
    position:static;
    max-width:240px;
    width:100%;
    justify-self:center;
    margin-bottom:24px;
  }
  .template-nav nav {
    gap:12px;
    flex-wrap:wrap;
  }
  .template-nav nav .active {
    padding:9px 14px;
  }
  .upload-stage {
    padding:0 14px 18px;
  }
  .upload-guidance {
    padding:24px 0 0;
    gap:20px;
    grid-template-columns:1fr;
  }
  .upload-guidance>div+div {
    border:0;
  }
  .upload-guidance>div {
    text-align:left;
    padding:0 12px;
  }
  .upload-drop {
    min-height:360px;
  }
  .setting-row {
    flex-wrap:wrap;
  }
  .editor-section {
    padding:18px;
  }
  .account-choice {
    flex-wrap:wrap;
  }
}

.platform-exclusive { display:inline-flex; align-items:center; gap:8px; background:var(--publish-fill); padding:9px 12px; border-radius:999px; font-size:12px; font-weight:600; white-space:nowrap; }
.platform-exclusive img { width:22px; height:22px; object-fit:contain; border-radius:6px; }
.note-title-row label,.note-description-row label { flex:0 0 42px; font-weight:700; font-size:14px; line-height:1.8; }
.note-description-row { display:flex; gap:12px; align-items:flex-start; }
.note-description-row textarea { flex:1; min-width:0; }
.preview-tabs { border-radius:999px; }
.nav-tools { flex-wrap:wrap; }
@media(max-width:1100px) { .template-nav { gap:12px; } .nav-tools { gap:10px; } }
</style>
