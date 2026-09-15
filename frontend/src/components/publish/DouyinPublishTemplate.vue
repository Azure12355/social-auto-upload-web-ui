<template>
  <div class="douyin-publish">
    <header class="platform-header"><nav><b>上传视频</b><router-link to="/image-publish">上传图文</router-link></nav><div class="platform-tools"><span class="platform-exclusive"><img v-if="platformLogo" :src="platformLogo" alt="" />抖音专属发布</span><button :disabled="busy" @click="$emit('advanced')">多平台发布</button><router-link to="/drafts">草稿箱</router-link></div></header>
    <section v-if="!video && !upload" class="upload-panel">
      <div class="guidance"><div v-for="item in guidance" :key="item.title"><component :is="item.icon" :size="44"/><section><strong>{{ item.title }}</strong><p>{{ item.text }}</p></section></div></div>
      <div class="drop-zone" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="drop"><CloudUpload :size="66"/><h1>点击上传 或直接将视频文件拖入此区域</h1><p>为了更好的观看体验，建议超过 40 秒的视频使用横版画幅</p><button class="primary upload-button" @click="fileInput.click()"><SquarePlus :size="20"/>上传视频<small>支持4K</small></button><button class="library" @click="$emit('library')">从素材库选择</button></div>
      <div class="account"><span>发布账号</span><slot name="account"/></div>
    </section>
    <div v-else class="editor-layout"><main>
      <section class="panel"><header><h2>基础信息</h2><button class="pill" @click="$emit('quick-fill')">快速填写</button></header>
        <div class="field"><label>发布账号</label><div><slot name="account"/></div></div>
        <div class="field"><label for="dy-title">作品描述 <CircleHelp :size="13"/></label><div class="description"><div class="title-input"><input id="dy-title" v-model="form.title" maxlength="30" placeholder="填写作品标题，为作品获得更多流量"/><small>{{ form.title?.length || 0 }}/30</small></div><textarea v-model="form.description" aria-label="作品简介" maxlength="1000" placeholder="添加作品简介"/><div class="tools"><button @click="topicOpen = !topicOpen">#添加话题</button><span>{{ form.description?.length || 0 }} / 1000</span></div><div class="topics"><button v-for="(tag,i) in form.tags || []" :key="tag" @click="form.tags.splice(i,1)">#{{ tag }} ×</button></div><form v-if="topicOpen" @submit.prevent="addTopic"><input v-model="topic" aria-label="话题名称" placeholder="最多 5 个话题（含活动）"/><button>添加</button></form></div></div>
        <div class="field"><label>官方活动 <CircleHelp :size="13"/></label><div><slot name="activity"/></div></div>
        <div class="field"><label>设置封面 <CircleHelp :size="13"/></label><div><slot name="cover"/><p class="hint">好封面会吸引更多人浏览作品</p></div></div>
        <div class="field"><label>添加合集</label><div><slot name="collection"/></div></div><div class="field"><label>自主声明</label><div><slot name="declaration"/></div></div>
      </section>
      <section class="panel"><header><h2>扩展信息</h2></header><div class="field"><label>视频章节</label><div class="unavailable"><ListVideo :size="24"/><span>为进度条增加章节信息，让视频结构更清晰<small>章节编辑暂未接入</small></span></div></div><div class="field"><label>添加标签</label><div><slot name="location"/></div></div><div class="field"><label>关联热点</label><div><slot name="hotspot"/></div></div></section>
      <section class="panel"><header><h2>发布设置</h2></header><div class="field"><label>谁可以看</label><div class="choice"><CircleDot :size="18"/>公开<small>其他可见范围暂未接入</small></div></div><div class="field"><label>保存权限</label><p class="hint">沿用平台默认设置</p></div><div class="field"><label>发布时间</label><div><slot name="schedule"/></div></div></section>
      <footer class="panel"><button class="primary" :disabled="busy || !video || !canPublish" @click="$emit('publish')">{{ submitting ? '提交中…' : '发布' }}</button><button class="secondary" :disabled="busy || !video" @click="$emit('save')">暂存草稿</button><button :disabled="busy" @click="$emit('advanced')">多平台编辑</button></footer>
    </main><aside><section class="video-preview"><video v-if="video" :src="video.url" :poster="cover?.url" controls preload="metadata"/><div v-else class="upload-progress"><Music2 :size="60"/><strong>{{ upload?.name }}</strong><p :class="{ error: upload?.status === 'failed' }">{{ upload?.status === 'failed' ? upload.error || '上传失败，请重新选择' : '正在上传至素材库，请勿关闭页面' }}</p><progress :value="upload?.percent || 0" max="100"/><small>{{ upload?.percent || 0 }}%</small><p v-if="upload?.speed">当前速度：{{ (upload.speed / 1024 / 1024).toFixed(1) }} MB/s</p></div><button :disabled="busy" @click="$emit('remove')">{{ video ? '更换视频' : '移除文件' }}</button></section><section class="panel assistant"><ClipboardCheck :size="20"/><strong>发文助手</strong><p>{{ form.title ? '标题已填写' : '填写标题，让作品更容易被发现' }}</p><p>{{ cover ? '已设置封面' : '选择清晰的封面，突出作品主题' }}</p></section></aside></div>
    <input ref="fileInput" type="file" accept="video/*,.mp4,.mov,.mkv,.avi" hidden @change="choose"/>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { Folder, Sparkles, PanelsTopLeft, CloudUpload, SquarePlus, CircleHelp, CircleDot, ListVideo, Music2, ClipboardCheck } from '@lucide/vue'
const props = defineProps({ platformLogo: { type: String, default: '' }, form: { type: Object, required: true }, video: Object, cover: Object, upload: Object, submitting: Boolean, canPublish: Boolean })
const emit = defineEmits(['upload','library','remove','save','publish','advanced','quick-fill'])
const fileInput = ref(null), dragging = ref(false), topicOpen = ref(false), topic = ref('')
const busy = computed(() => props.submitting || ['uploading','pending'].includes(props.upload?.status))
const guidance = [
  { title:'视频大小和格式', text:'支持 1 小时以内、16GB 以内的视频，鼓励优质中长视频完整表达', icon:Folder },
  { title:'视频画质', text:'支持上传 4K 视频，让好内容以更高清的方式被看见', icon:Sparkles },
  { title:'视频画幅', text:'建议使用 16:9、9:16、3:4、4:3 等常用视频比例', icon:PanelsTopLeft },
]
function choose(event) { const file = event.target.files?.[0]; if (file) emit('upload',file); event.target.value = '' }
function drop(event) { dragging.value = false; const file = event.dataTransfer.files?.[0]; if (file && !busy.value) emit('upload',file) }
function addTopic() {
  const value = topic.value.trim().replace(/^#/,'')
  if (!value || (props.form.tags?.length || 0) + (props.form.activityId?.length || 0) >= 5) return
  props.form.tags ||= []
  if (!props.form.tags.includes(value)) props.form.tags.push(value)
  topic.value = ''
}
</script>
<style scoped src="./douyin-publish.css"></style>
