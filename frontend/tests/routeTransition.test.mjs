import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'

// Exercise the actual route transition template without opening a browser.
const source = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
const template = source.match(/<router-view v-slot="\{ Component \}">([\s\S]*?)<\/router-view>/)[1]
const { code } = compile(template, { mode: 'function' })
const render = new Function('Vue', code)(Vue)
const node = (type, text = '') => ({ type, text, children: [], parent: null })
const renderer = Vue.createRenderer({
  createElement: node, createText: text => node('text', text), createComment: text => node('comment', text),
  setText: (n, text) => { n.text = text }, setElementText: (n, text) => { n.text = text; n.children = [] },
  parentNode: n => n.parent, nextSibling: n => n.parent?.children[n.parent.children.indexOf(n) + 1],
  patchProp() {},
  insert(n, parent, anchor = null) {
    if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1)
    n.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, n)
  },
  remove(n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = null },
})
const textContent = n => n.text + n.children.map(textContent).join('')

test('navigation leaves a multi-root publisher and renders subsequent pages without reload', async () => {
  const Publisher = { render: () => [Vue.h('aside', 'distribution'), Vue.h('section', 'publisher')] }
  const Gallery = { render: () => Vue.h('section', 'gallery') }
  const Drafts = { render: () => Vue.h('section', 'drafts') }
  const Component = Vue.shallowRef(Publisher)
  const route = Vue.reactive({ path: '/publish-center' })
  const root = node('root')
  const app = renderer.createApp({ setup: () => ({ Component, route }), render })
  app.config.warnHandler = () => {}
  app.mount(root)
  for (const [path, component, expected] of [
    ['/image-publish', Gallery, 'gallery'], ['/drafts', Drafts, 'drafts'],
    ['/publish-center', Publisher, 'distributionpublisher'], ['/drafts', Drafts, 'drafts'],
  ]) {
    route.path = path
    Component.value = component
    await Vue.nextTick()
    await Vue.nextTick()
    await Vue.nextTick()
    assert.equal(textContent(root), expected)
  }
  app.unmount()
})
