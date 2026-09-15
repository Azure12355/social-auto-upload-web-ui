import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, h, ref, nextTick } from 'vue'

// Exercise the real Vue component lifecycle without launching a browser.
test('number animation settles, handles updates and missing data, and releases frames', async () => {
  const source = await readFile(new URL('../src/components/AnimatedNumber.vue', import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  const compiled = compileScript(descriptor, { id: 'number-test', inlineTemplate: true })
  const temporary = new URL(`./.animated-number-${process.pid}.mjs`, import.meta.url)
  const saved = { window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame }
  const frames = new Map()
  let id = 0
  let listener
  const preference = { matches: false, addEventListener: (_, cb) => { listener = cb }, removeEventListener: () => { listener = null } }
  globalThis.window = { matchMedia: () => preference }
  globalThis.requestAnimationFrame = cb => { frames.set(++id, cb); return id }
  globalThis.cancelAnimationFrame = key => frames.delete(key)
  const node = () => ({ children: [], text: '', props: {} })
  const renderer = createRenderer({
    createElement: node, createText: text => ({ ...node(), text }), createComment: node,
    setText: (el, text) => { el.text = text }, setElementText: (el, text) => { el.text = text },
    patchProp: (el, key, _, value) => { el.props[key] = value },
    insert: (el, parent) => { parent.children.push(el) }, remove: () => {},
    parentNode: () => null, nextSibling: () => null,
  })
  let app
  try {
    await writeFile(temporary, compiled.content)
    const { default: AnimatedNumber } = await import(temporary.href)
    const value = ref(100)
    const root = node()
    app = renderer.createApp({ render: () => h(AnimatedNumber, { value: value.value }) })
    app.mount(root)
    const text = () => root.children[0].children[0].text
    const advance = async offset => {
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach(cb => cb(performance.now() + offset))
      await nextTick()
    }
    assert.equal(text(), '0')
    await advance(300)
    assert.ok(Number(text()) > 0 && Number(text()) < 100)
    await advance(800)
    assert.equal(text(), '100')
    value.value = 25
    await nextTick()
    await advance(800)
    assert.equal(text(), '25')
    value.value = null
    await nextTick()
    assert.equal(text(), '—')
    preference.matches = true
    listener()
    value.value = 1234
    await nextTick()
    assert.equal(text(), '1,234')
    assert.equal(frames.size, 0)
    preference.matches = false
    value.value = 1500
    await nextTick()
    assert.ok(frames.size > 0)
    app.unmount()
    app = null
    assert.equal(frames.size, 0)
    assert.equal(listener, null)
  } finally {
    app?.unmount()
    Object.assign(globalThis, saved)
    await unlink(temporary).catch(() => {})
  }
})
