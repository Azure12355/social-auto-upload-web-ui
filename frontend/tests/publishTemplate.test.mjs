import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, h, reactive, nextTick } from 'vue'

// Render the actual component with Vue's host renderer; no browser or network requests.
test('publishing template handles upload, editing, preview and submission states', async () => {
  const source = await readFile(new URL('../src/components/publish/PublishTemplate.vue', import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  const compiled = compileScript(descriptor, { id: 'publish-template-test', inlineTemplate: true, templateOptions: { compilerOptions: { hoistStatic: false } } })
  const temporary = new URL(`./.publish-template-${process.pid}.mjs`, import.meta.url)
  const makeNode = (type = '', text = '') => ({ type, text, tagName: type.toUpperCase(), children: [], props: {}, style: {}, parent: null, getRootNode() { return { activeElement: null } }, addEventListener() {}, removeEventListener() {} })
  const renderer = createRenderer({
    createElement: type => makeNode(type), createText: text => makeNode('text', text), createComment: () => makeNode('comment'),
    setText: (el, text) => { el.text = text }, setElementText: (el, text) => { el.text = text; el.children = [] },
    patchProp: (el, key, _, value) => { el.props[key] = value },
    insert(el, parent, anchor) { if (el.parent) { const previous = el.parent.children.indexOf(el); if (previous >= 0) el.parent.children.splice(previous, 1) }; el.parent = parent; const index = parent.children.indexOf(anchor); parent.children.splice(index < 0 ? parent.children.length : index, 0, el) },
    remove(el) { if (el.parent) { const index = el.parent.children.indexOf(el); if (index >= 0) el.parent.children.splice(index, 1); el.parent = null } },
    parentNode: el => el.parent, nextSibling: el => el.parent?.children[el.parent.children.indexOf(el) + 1] || null,
  })
  const descendants = el => [el, ...el.children.flatMap(descendants)]
  const text = el => el.text + el.children.map(text).join('')
  const originalDocumentClass = globalThis.Document
  const originalShadowRoot = globalThis.ShadowRoot
  globalThis.Document = class {}
  globalThis.ShadowRoot = class {}
  const originalDocument = globalThis.document
  globalThis.document = { activeElement: null }
  let app
  try {
    await writeFile(temporary, compiled.content)
    const { default: Template } = await import(temporary.href)
    const state = reactive({ form: {title: '', description: '', tags: []}, video: null, upload: null, canPublish: false, submitting: false })
    const uploads = []
    let published = 0
    const root = makeNode('root')
    app = renderer.createApp({ render: () => h(Template, { ...state, onUpload: file => uploads.push(file), onPublish: () => published++ }) })
    app.component('router-link', { render() { return h('a', {}, this.$slots.default?.()) } })
    app.mount(root)
    const find = predicate => descendants(root).find(predicate)
    assert.match(text(root), /拖拽视频到此或点击上传/)
    assert.match(text(root), /小红书专属发布/)
    assert.doesNotMatch(text(root), /写长文|发播客/)
    const dropped = { name: 'test.mp4', type: 'video/mp4' }
    find(el => el.props.class?.includes('upload-drop')).props.onDrop({ preventDefault() {}, dataTransfer: {files: [dropped]} })
    assert.equal(uploads[0], dropped)
    state.upload = {name:'test.mp4',status:'uploading',percent:35,speed:1048576}
    await nextTick()
    assert.match(text(root), /上传中 35%/)
    assert.doesNotMatch(text(root), /智能标题|添加章节|PK 封面/)
    assert.equal(find(el => el.type === 'button' && text(el) === '用户'), undefined)
    assert.ok(find(el => el.type === 'label' && text(el) === '标题'))
    assert.ok(find(el => el.type === 'label' && text(el) === '描述'))
    assert.match(text(root), /1.0.*MB\/s/)
    const publishButton = () => find(el => el.type === 'button' && text(el) === '发布')
    assert.equal(publishButton().props.disabled, true)
    state.video = {name:'test.mp4',url:'/test.mp4'}
    state.upload.status = 'success'
    state.form.title = '我的视频标题'
    state.form.description = '发布模板正文'
    state.canPublish = true
    await nextTick()
    assert.match(text(root), /上传完成/)
    assert.match(text(root), /我的视频标题/)
    assert.equal(find(el => el.type === 'video').props.src, '/test.mp4')
    assert.equal(publishButton().props.disabled, false)
    publishButton().props.onClick()
    assert.equal(published, 1)
    find(el => el.type === 'button' && text(el) === '话题').props.onClick()
    await nextTick()
    const topicInput = find(el => el.props['aria-label'] === '话题名称')
    topicInput.props['onUpdate:modelValue']('#创作日常')
    find(el => el.type === 'form').props.onSubmit({preventDefault(){}})
    await nextTick()
    assert.deepEqual([...state.form.tags], ['创作日常'])
    find(el => el.type === 'button' && el.props['aria-label'] === '移除话题 创作日常').props.onClick()
    await nextTick()
    assert.equal(state.form.tags.length, 0)
    state.submitting = true
    await nextTick()
    assert.equal(find(el => el.type === 'button' && text(el) === '提交中…').props.disabled, true)
    state.video = null
    state.submitting = false
    state.upload = {name:'test.mp4',status:'failed',error:'网络连接失败',percent:35}
    await nextTick()
    assert.match(text(root), /网络连接失败/)
    assert.equal(publishButton().props.disabled, true)
    state.universal = true
    state.upload = null
    await nextTick()
    assert.match(text(root), /多平台分发/)
    assert.doesNotMatch(text(root), /专属发布|加入合集|关联活动/)
    assert.ok(find(el => el.props['aria-label'] === '笔记标题'))
    assert.equal(find(el => el.type === 'button' && text(el) === '暂存草稿').props.disabled, false)
    assert.equal(find(el => el.type === 'button' && text(el) === '一键分发').props.disabled, true)
    state.video = { name: 'test.mp4', url: '/test.mp4' }
    await nextTick()
    assert.equal(find(el => el.type === 'button' && text(el) === '一键分发').props.disabled, false)
  } finally { globalThis.document = originalDocument; globalThis.Document = originalDocumentClass; globalThis.ShadowRoot = originalShadowRoot; app?.unmount(); await unlink(temporary).catch(() => {}) }
})
