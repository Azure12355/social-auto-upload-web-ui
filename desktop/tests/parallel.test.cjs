const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')

// Exercise the actual main-process handlers without starting Electron or uploading files.
function harness(dialog = { showMessageBox: async () => ({ response: 1 }) }) {
  const handlers = new Map()
  const app = { setName() {}, commandLine: { appendSwitch() {} }, requestSingleInstanceLock: () => false,
    quit() {}, whenReady: () => new Promise(() => {}), on() {} }
  const filename = path.join(__dirname, '../main.cjs')
  const localRequire = createRequire(filename)
  const context = vm.createContext({ require: name => name === 'electron' ? {
    app, dialog, ipcMain: { handle: (name, action) => handlers.set(name, action) },
  } : localRequire(name), __dirname: path.dirname(filename), process: { platform: process.platform, on() {} }, setTimeout, clearTimeout, URL })
  vm.runInContext(fs.readFileSync(filename, 'utf8') + `
    globalThis.api = { tasks, runTask, bindWorkbenchViewLifecycle, interruptTask,
      setWorker(fn) { worker = fn }, setCreateView(fn) { createView = fn }, setUtility(fn) { utility = fn },
      setWindow(value) { win = value }
    }`, context)
  const sender = { mainFrame: { url: 'http://127.0.0.1:5174/' }, send() {} }
  context.api.setWindow({ webContents: sender, isDestroyed: () => false, getContentSize: () => [1400, 900] })
  return { ...context.api, invoke: (name, value) => handlers.get('distribution:' + name)({ sender, senderFrame: sender.mainFrame }, value) }
}
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
function task(id) {
  return { id, account: { id }, status: 'queued', targetId: `target-${id}`, snapshot: {},
    view: { webContents: { isDestroyed: () => false } } }
}
test('all five workers start before any finishes; repeated starts are ignored', async () => {
  const h = harness(), workers = []
  h.setWorker((request, emit) => {
    const done = deferred(); workers.push({ ...done, request, emit })
    return { done: done.promise }
  })
  const tasks = Array.from({ length: 5 }, (_, i) => task(i + 1))
  tasks.forEach(t => h.tasks.set(t.id, t))
  const runs = tasks.map(t => h.runTask(t))
  await h.runTask(tasks[0])
  assert.equal(workers.length, 5)
  assert.equal(new Set(workers.map(w => w.request.targetId)).size, 5)
  workers.forEach(w => { w.emit({ status: 'ready' }); w.resolve() })
  await Promise.all(runs)
  assert.ok(tasks.every(t => t.status === 'ready' && !t.running && !t.child))
})
test('one failed worker does not stop or delay another worker', async () => {
  const h = harness(), workers = []
  h.setWorker((_request, emit) => {
    const done = deferred(); workers.push({ ...done, emit }); return { done: done.promise }
  })
  const a = task(1), b = task(2)
  h.tasks.set(1, a); h.tasks.set(2, b)
  const first = h.runTask(a), second = h.runTask(b)
  workers[0].reject(new Error('upload failed'))
  await first
  assert.equal(a.status, 'failed')
  assert.equal(b.running, true)
  workers[1].emit({ status: 'ready' }); workers[1].resolve()
  await second
  assert.equal(b.status, 'ready')
})
test('slow page loading and login do not hold back a ready page', async () => {
  const h = harness(), pages = new Map(), started = []
  h.setUtility(async () => ({ accounts: [1, 2, 3].map(id => ({ id, platformId: id })) }))
  h.setCreateView(async t => {
    const load = deferred(); pages.set(t.account.id, load)
    await load.promise
    t.view = { webContents: { isDestroyed: () => false } }; t.targetId = `target-${t.account.id}`
    if (t.account.id === 2) { t.stopped = true; t.status = 'login' }
  })
  h.setWorker((request, emit) => { started.push(request.accountId); emit({ status: 'ready' }); return { done: Promise.resolve() } })
  await h.invoke('prepare', [{ publishAccountIds: [1, 2, 3] }])
  assert.equal(pages.size, 3)
  pages.get(2).resolve(); pages.get(3).resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(started, [3])
  assert.equal([...h.tasks.values()].find(t => t.account.id === 2).status, 'login')
  pages.get(1).resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(started, [3, 1])
})

test('workbench reload and route navigation hide native views without closing tasks', () => {
  const { EventEmitter } = require('node:events')
  const h = harness(), contents = new EventEmitter()
  const visible = new Map()
  for (const id of [1, 2]) {
    const t = task(id)
    t.status = 'uploading'
    t.view.setVisible = value => visible.set(id, value)
    visible.set(id, true)
    h.tasks.set(id, t)
  }
  h.bindWorkbenchViewLifecycle(contents)
  contents.emit('did-start-navigation', {}, 'https://frame.example', false, false)
  assert.ok([...visible.values()].every(Boolean))
  for (const inPlace of [false, true]) {
    visible.set(1, true)
    contents.emit('did-start-navigation', {}, 'http://127.0.0.1:5174/#/drafts', inPlace, true)
    assert.ok([...visible.values()].every(value => !value))
    assert.equal(h.tasks.size, 2)
    assert.ok([...h.tasks.values()].every(t => t.status === 'uploading' && !t.stopped))
  }
  visible.set(1, true)
  contents.emit('render-process-gone', {}, { reason: 'crashed' })
  assert.equal(visible.get(1), false)
  assert.equal(h.tasks.size, 2)
})

test('switching tabs and hiding preserves pages, workers and selected account', async () => {
  const h = harness(), visibility = new Map()
  for (const id of [1, 2]) {
    const t = task(id)
    t.view.setVisible = value => visibility.set(id, value)
    t.view.setBounds = () => {}
    h.tasks.set(id, t)
  }
  const bounds = { x: 200, y: 100, width: 900, height: 700 }
  await h.invoke('show', { id: 1, bounds })
  await h.invoke('show', { id: 2, bounds })
  assert.equal(visibility.get(1), false)
  assert.equal(visibility.get(2), true)
  await h.invoke('hide')
  assert.equal(visibility.get(2), false)
  assert.equal(h.invoke('list').find(t => t.selected).id, 2)
  assert.equal(h.tasks.size, 2)
})
test('interrupted workers cannot overwrite failure with late success', async () => {
  const h = harness(), done = deferred()
  let emit, killed = 0
  h.setWorker((_request, onEvent) => { emit = onEvent; return { done: done.promise, kill: () => killed++ } })
  const t = task(1); h.tasks.set(1, t)
  const run = h.runTask(t)
  h.interruptTask(t, 'failed', 'page crashed')
  emit({ status: 'ready' })
  done.resolve()
  await run
  assert.equal(killed, 1)
  assert.equal(t.status, 'failed')
  assert.equal(t.detail, 'page crashed')
})
test('worker exit without completion is failure, not perpetual preparation', async () => {
  const h = harness(), t = task(1)
  h.tasks.set(1, t)
  h.setWorker(() => ({ done: Promise.resolve() }))
  await h.runTask(t)
  assert.equal(t.status, 'failed')
  assert.equal(t.running, false)
})
test('repeated retry starts only one worker after the old worker fully stops', async () => {
  const confirm = deferred(), old = deferred(), next = deferred()
  const h = harness({ showMessageBox: () => confirm.promise })
  let starts = 0, kills = 0
  const t = task(1); t.status = 'failed'; t.child = { done: old.promise, kill: () => kills++ }
  h.tasks.set(1, t)
  h.setWorker(() => { starts++; return { done: next.promise } })
  const retry = h.invoke('retry', 1)
  await h.invoke('retry', 1)
  confirm.resolve({ response: 1 })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(kills, 1)
  assert.equal(starts, 0)
  old.resolve()
  await retry
  assert.equal(starts, 1)
  next.resolve()
  await new Promise(resolve => setImmediate(resolve))
})
test('refresh affects only the chosen page and does not upload again', async () => {
  const h = harness(), loaded = []
  h.setWorker(() => { throw new Error('refresh must not upload') })
  for (const id of [1, 2]) {
    const t = task(id)
    t.account.platformId = 1
    t.view.webContents.getURL = () => 'https://creator.xiaohongshu.com/'
    t.view.webContents.loadURL = async url => loaded.push([id, url])
    h.tasks.set(id, t)
  }
  await h.invoke('reload', 1)
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0][0], 1)
  assert.equal(h.tasks.get(1).status, 'manual')
  assert.equal(h.tasks.get(2).status, 'queued')
  assert.equal(h.tasks.get(2).stopped, undefined)
})
