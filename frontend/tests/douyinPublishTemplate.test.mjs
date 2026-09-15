import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, h, reactive, nextTick } from 'vue'

// Render the actual component with Vue's host renderer; no browser or network requests.
test('Douyin template handles upload, preview, topics and submission states', async () => {
  const source = await readFile(new URL('../src/components/publish/DouyinPublishTemplate.vue', import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  const compiled = compileScript(descriptor, { id: 'publish-template-test', inlineTemplate: true, templateOptions: { compilerOptions: { hoistStatic: false } } })
  const temporary = new URL(`./.douyin-template-${process.pid}.mjs`, import.meta.url)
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
    assert.match(text(root), /点击上传 或直接将视频文件拖入此区域/)
    const dropped = { name: 'test.mp4', type: 'video/mp4' }
    find(el => el.props.class?.includes('drop-zone')).props.onDrop({ preventDefault() {}, dataTransfer: {files: [dropped]} })
    assert.equal(uploads[0], dropped)
    state.upload = {name:'test.mp4',status:'uploading',percent:35,speed:1048576}
    await nextTick()
    assert.match(text(root), /35%/)
    assert.match(text(root), /1.0.*MB\/s/)
    const publishButton = () => find(el => el.type === 'button' && text(el) === '发布')
    assert.equal(publishButton().props.disabled, true)
    state.video = {name:'test.mp4',url:'/test.mp4'}
    state.upload.status = 'success'
    state.form.title = '我的视频标题'
    state.form.description = '发布模板正文'
    state.canPublish = true
    await nextTick()
    assert.equal(find(el => el.type === 'video').props.src, '/test.mp4')
    assert.equal(publishButton().props.disabled, false)
    publishButton().props.onClick()
    assert.equal(published, 1)
    find(el => el.type === 'button' && text(el) === '#添加话题').props.onClick()
    await nextTick()
    const topicInput = find(el => el.props['aria-label'] === '话题名称')
    topicInput.props['onUpdate:modelValue']('#创作日常')
    find(el => el.type === 'form').props.onSubmit({preventDefault(){}})
    await nextTick()
    assert.deepEqual([...state.form.tags], ['创作日常'])
    find(el => el.type === 'button' && text(el) === '#创作日常 ×').props.onClick()
    await nextTick()
    assert.equal(state.form.tags.length, 0)
    state.form.tags = ['一', '二', '三', '四']
    state.form.activityId = ['activity']
    topicInput.props['onUpdate:modelValue']('超出上限')
    find(el => el.type === 'form').props.onSubmit({preventDefault(){}})
    assert.equal(state.form.tags.length, 4)
    state.submitting = true
    await nextTick()
    assert.equal(find(el => el.type === 'button' && text(el) === '提交中…').props.disabled, true)
    state.video = null
    state.submitting = false
    state.upload = {name:'test.mp4',status:'failed',error:'网络连接失败',percent:35}
    await nextTick()
    assert.match(text(root), /网络连接失败/)
    assert.equal(publishButton().props.disabled, true)
  } finally { globalThis.document = originalDocument; globalThis.Document = originalDocumentClass; globalThis.ShadowRoot = originalShadowRoot; app?.unmount(); await unlink(temporary).catch(() => {}) }
})
