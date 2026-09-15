import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('cover editor opens one requested crop ratio and resets to legacy dual-ratio mode', async () => {
  const source = await readFile(new URL('../src/components/CoverEditorDialog.vue', import.meta.url), 'utf8')
  const body = source.match(/function open\(orientation, ratio, single = false\) \{([\s\S]*?)\n\}/)[1]
  const orientation = { value: '' }, single = { value: null }, active = { value: '' }, visible = { value: false }, panels = {}
  const tabs = { get value() { return single.value ? [single.value] : orientation.value === 'portrait' ? ['3:4', '9:16'] : ['4:3', '16:9'] } }
  const primary = { get value() { return tabs.value[0] } }
  const open = new Function('activeOrientation', 'singleRatio', 'panels', 'ratioTabs', 'activeTab', 'primaryRatio', 'visible', 'loadFrames', 'nextTick', 'maybeLoadPanelCover', `return function(orientation, ratio, single = false) {${body}}`)(orientation, single, panels, tabs, active, primary, visible, () => {}, fn => fn(), () => {})
  for (const ratio of ['4:3', '3:4', '16:9', '2.35:1']) {
    open(ratio === '3:4' ? 'portrait' : 'landscape', ratio, true)
    assert.deepEqual(Object.keys(panels), [ratio])
    assert.equal(active.value, ratio)
  }
  open('landscape', '16:9')
  assert.deepEqual(Object.keys(panels), ['4:3', '16:9'])
  assert.equal(active.value, '16:9')
  open('portrait')
  assert.deepEqual(Object.keys(panels), ['3:4', '9:16'])
})
