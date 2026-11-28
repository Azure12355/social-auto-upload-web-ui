const { app, BrowserWindow, WebContentsView, ipcMain, dialog, Menu } = require('electron')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs')
const { platforms, allowedURL, validateSnapshots, boundsWithin } = require('./policy.cjs')
const root = path.resolve(__dirname, '..')
const workbenchURL = 'http://127.0.0.1:5174/'
const python = path.join(root, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
let win, endpoint, activeId, selectedId, quitting = false, creating = false
const tasks = new Map()
const initializedAccounts = new Set()
const utilityWorkers = new Set()
app.setName('蔚蓝创作台')
// Chromium chooses an ephemeral local port. It is never sent to the renderer.
app.commandLine.appendSwitch('remote-debugging-port', '0')
app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1')
const primaryInstance = app.requestSingleInstanceLock()
if (!primaryInstance) app.quit()
if (primaryInstance) {
  try { fs.unlinkSync(path.join(app.getPath('userData'), 'DevToolsActivePort')) } catch {}
}

function publicTasks() {
  return [...tasks.values()].map(({ id, account, title, status, detail, warning, loading }) => ({ id, account, title, status, detail, warning, loading, selected: id === selectedId }))
}
function changed() {
  if (win && !win.isDestroyed()) win.webContents.send('distribution:changed', publicTasks())
}
function update(task, value) { Object.assign(task, value); changed() }
function worker(request, onEvent = () => {}) {
  const child = spawn(python, ['-m', 'services.desktop_worker'], { cwd: path.join(root, 'backend'), stdio: ['pipe', 'pipe', 'ignore'] })
  let result
  const lines = createInterface({ input: child.stdout })
  lines.on('line', line => {
    if (!line.startsWith('DESKTOP_EVENT:')) return
    try { result = JSON.parse(line.slice(14)); onEvent(result) } catch { /* ignore non-protocol output */ }
  })
  child.stdin.on('error', () => {})
  child.stdin.end(JSON.stringify(request))
  child.done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve(result) : reject(new Error(result?.detail || '桌面自动填写进程已停止')))
  })
  return child
}
async function utility(request) {
  const child = worker(request)
  utilityWorkers.add(child)
  const timeout = setTimeout(() => child.kill(), 30000)
  try { return await child.done } finally { clearTimeout(timeout); utilityWorkers.delete(child) }
}
function hideViews() {
  for (const task of tasks.values()) if (task.view) task.view.setVisible(false)
  activeId = null
}
function bindWorkbenchViewLifecycle(contents) {
  // Reloads do not run Vue unmount hooks; native child views outlive the renderer.
  contents.on('did-start-navigation', (_event, _url, _inPlace, isMainFrame) => {
    if (isMainFrame) hideViews()
  })
  contents.on('render-process-gone', hideViews)
}
function interruptTask(task, status, detail) {
  task.runVersion = (task.runVersion || 0) + 1
  task.stopped = true
  task.child?.kill()
  update(task, { status, detail })
}
async function stopWorker(task) {
  task.stopped = true
  const child = task.child
  child?.kill()
  if (child) await child.done.catch(() => {})
}
function destroyTask(task) {
  task.stopped = true
  task.child?.kill()
  if (task.view && !task.view.webContents.isDestroyed()) {
    if (win && !win.isDestroyed()) win.contentView.removeChildView(task.view)
    task.view.webContents.close({ waitForBeforeUnload: false })
  }
}
function closeAll() { for (const task of tasks.values()) destroyTask(task); tasks.clear(); activeId = null; selectedId = null; changed() }

async function importLogin(task) {
  if (initializedAccounts.has(task.account.id)) return
  const ses = task.view.webContents.session
  // Prefer the session the user has already logged into in the desktop app.
  if ((await ses.cookies.get({})).length) { initializedAccounts.add(task.account.id); return }
  const { storage = {} } = await utility({ action: 'bootstrap', accountId: task.account.id })
  for (const cookie of storage.cookies || []) {
    const url = `${cookie.secure ? 'https' : 'http'}://${cookie.domain.replace(/^\./, '')}${cookie.path || '/'}`
    if (!allowedURL(url.replace(/^http:/, 'https:'), task.account.platformId)) continue
    const value = { url, name: cookie.name, value: cookie.value, path: cookie.path || '/', secure: !!cookie.secure, httpOnly: !!cookie.httpOnly }
    if (cookie.domain.startsWith('.')) value.domain = cookie.domain
    if (cookie.expires > 0) value.expirationDate = cookie.expires
    if (cookie.sameSite) value.sameSite = { None: 'no_restriction', Lax: 'lax', Strict: 'strict' }[cookie.sameSite]
    await ses.cookies.set(value)
  }
  const origins = (storage.origins || []).filter(item => allowedURL(item.origin, task.account.platformId))
  if (origins.length) {
    const restore = async () => {
      if (task.view.webContents.isDestroyed()) return
      const origin = new URL(task.view.webContents.getURL()).origin
      const saved = origins.find(item => item.origin === origin)
      if (!saved) return
      task.view.webContents.removeListener('dom-ready', restore)
      await task.view.webContents.executeJavaScript(`for (const item of ${JSON.stringify(saved.localStorage || [])}) localStorage.setItem(item.name, item.value)`).catch(() => {})
    }
    task.view.webContents.on('dom-ready', restore)
  }
  initializedAccounts.add(task.account.id)
}
async function createView(task) {
  const view = new WebContentsView({ webPreferences: {
    partition: `persist:creator-account-${task.account.id}`, sandbox: true,
    nodeIntegration: false, contextIsolation: true, backgroundThrottling: false,
  } })
  task.view = view
  win.contentView.addChildView(view)
  view.setBounds({ x: 0, y: 180, width: 1200, height: 650 })
  view.setVisible(false)
  const wc = view.webContents
  wc.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  wc.session.setPermissionCheckHandler(() => false)
  const guard = (event, url) => { if (!allowedURL(url, task.account.platformId)) event.preventDefault() }
  wc.on('will-navigate', guard)
  wc.on('will-redirect', guard)
  wc.setWindowOpenHandler(({ url }) => {
    // Keep platform navigation inside its own view; never open an external tab.
    if (allowedURL(url, task.account.platformId)) wc.loadURL(url).catch(() => {})
    return { action: 'deny' }
  })
  const checkLogin = (_event, url) => {
    if (!allowedURL(url, task.account.platformId)) return
    const location = new URL(url)
    if (/login|passport/.test(location.pathname + location.hostname) && ['opening', 'queued', 'preparing', 'uploading', 'filling'].includes(task.status)) {
      task.stopped = true
      task.child?.kill()
      update(task, { status: 'login', detail: '登录已失效，请在内嵌页面扫码登录后重新自动填写' })
    }
  }
  wc.on('did-navigate', checkLogin)
  wc.on('did-navigate-in-page', checkLogin)
  wc.on('did-start-loading', () => { if (tasks.has(task.id)) update(task, { loading: true }) })
  wc.on('did-stop-loading', () => { if (tasks.has(task.id)) update(task, { loading: false }) })
  wc.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3 && tasks.has(task.id)) interruptTask(task, 'failed', '平台页面加载失败，请检查网络后刷新页面或重新填写')
  })
  wc.on('render-process-gone', () => {
    task.targetId = null
    if (tasks.has(task.id)) interruptTask(task, 'failed', '平台页面已停止，请刷新页面或重新填写；其他账号不受影响')
  })
  await importLogin(task)
  if (task.stopped || !tasks.has(task.id)) return
  wc.debugger.attach('1.3')
  try { task.targetId = (await wc.debugger.sendCommand('Target.getTargetInfo')).targetInfo.targetId }
  finally { wc.debugger.detach() }
  await wc.loadURL(platforms[task.account.platformId].url)
}
async function runTask(task) {
  if (quitting || task.running || task.stopped || !tasks.has(task.id) || task.status !== 'queued') return
  task.running = true
  const version = task.runVersion = (task.runVersion || 0) + 1
  update(task, { status: 'preparing', detail: '正在打开平台发布页面' })
  try {
    if (!task.view || task.view.webContents.isDestroyed() || !task.targetId) {
      if (task.view && !task.view.webContents.isDestroyed()) {
        win.contentView.removeChildView(task.view)
        task.view.webContents.close({ waitForBeforeUnload: false })
      }
      await createView(task)
    }
    if (task.stopped || !tasks.has(task.id)) return
    const child = worker({ endpoint, targetId: task.targetId, accountId: task.account.id, snapshot: task.snapshot }, event => {
      if (!task.stopped && tasks.has(task.id) && task.runVersion === version) update(task, Object.fromEntries(Object.entries(event).filter(([key]) => ['status', 'detail', 'warning'].includes(key))))
    })
    task.child = child
    const timer = setTimeout(() => {
      interruptTask(task, 'failed', '自动填写超时，页面已保留，可手动接管')
    }, 30 * 60 * 1000)
    try {
      await child.done
      if (!task.stopped && tasks.has(task.id) && !['ready', 'failed', 'login'].includes(task.status)) {
        update(task, { status: 'failed', detail: '自动填写进程结束，但未确认完成，请检查页面后重试' })
      }
    } finally { clearTimeout(timer); task.child = null }
  } catch (error) {
    if (!task.stopped && tasks.has(task.id)) update(task, { status: 'failed', detail: '自动填写未完成，请检查内嵌页面或重试' })
  } finally {
    task.running = false
    // A retry requested as the previous worker exits must not be lost.
    if (!task.stopped && task.status === 'queued') void runTask(task)
  }
}
function trusted(event) {
  if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || new URL(event.senderFrame.url).origin !== new URL(workbenchURL).origin) throw new Error('拒绝非工作台调用')
}
function handle(name, action) { ipcMain.handle('distribution:' + name, (event, value) => { trusted(event); return action(value) }) }
handle('list', () => publicTasks())
handle('prepare', async videos => {
  if (tasks.size || creating) throw new Error('已有分发会话，请先完成或关闭当前会话')
  const jobs = validateSnapshots(videos)
  creating = true
  let accounts
  try {
    ({ accounts } = await utility({ action: 'accounts', ids: [...new Set(jobs.map(job => job.accountId))] }))
  } finally { creating = false }
  for (const job of jobs) {
    const id = randomUUID()
    const video = job.snapshot.commonConfig?.videoLandscape || job.snapshot.commonConfig?.videoPortrait
    tasks.set(id, { id, account: accounts.find(item => item.id === job.accountId), snapshot: job.snapshot,
      title: job.snapshot.universalContent?.title || video?.name || '未命名视频',
      status: 'opening', detail: '正在打开平台页面', stopped: false })
  }
  changed()
  // Each page starts uploading as soon as it is ready, independently of the others.
  for (const task of [...tasks.values()]) {
    void (async () => {
      try {
        await createView(task)
        if (task.stopped || !tasks.has(task.id)) return
        update(task, { status: 'queued', detail: '正在启动自动上传' })
        await runTask(task)
      } catch {
        if (!task.stopped && tasks.has(task.id)) update(task, { status: 'failed', detail: '平台页面加载失败，请重试或手动接管' })
      }
    })()
  }
  return publicTasks()
})
handle('show', ({ id, bounds }) => {
  const task = tasks.get(id)
  if (!task) throw new Error('账号会话已结束')
  if (activeId !== id) hideViews()
  activeId = id; selectedId = id
  if (task.view && !task.view.webContents.isDestroyed()) {
    const [width, height] = win.getContentSize()
    task.view.setBounds(boundsWithin(bounds, width, height)); task.view.setVisible(true)
  }
})
handle('hide', hideViews)
handle('takeover', async id => {
  const task = tasks.get(id)
  if (!task) return
  if (task.status === 'opening' || task.retrying || task.reloading) return
  await stopWorker(task)
  if (!tasks.has(id)) return
  if (!task.view || task.view.webContents.isDestroyed()) {
    task.stopped = false
    await createView(task)
    task.stopped = true
  }
  if (!allowedURL(task.view.webContents.getURL(), task.account.platformId)) await task.view.webContents.loadURL(platforms[task.account.platformId].url)
  update(task, { status: 'manual', detail: '已交给你操作，请在平台页面检查并确认发布' })
})
handle('retry', async id => {
  const task = tasks.get(id)
  if (!task || !['failed', 'manual', 'ready', 'login'].includes(task.status)) return
  if (task.retrying || task.reloading) return
  task.retrying = true
  try {
  const response = await dialog.showMessageBox(win, { type: 'question', message: '重新自动填写？', detail: '将重新打开发布页并上传视频，当前平台页面的手动修改可能丢失。', buttons: ['取消', '重新填写'], defaultId: 0, cancelId: 0 })
  if (response.response !== 1 || !tasks.has(id)) return
  await stopWorker(task)
  if (!tasks.has(id)) return
  task.stopped = false; task.warning = ''; update(task, { status: 'queued', detail: '等待重新填写' }); void runTask(task)
  } finally { task.retrying = false }
})
handle('reload', async id => {
  const task = tasks.get(id)
  if (!task || task.reloading || task.retrying) return
  task.reloading = true
  try {
    const { response } = await dialog.showMessageBox(win, { type: 'warning', message: '刷新当前平台页面？', detail: '将停止该账号的自动填写，未保存的平台内容可能丢失。其他账号继续运行；刷新不会重新上传视频。', buttons: ['取消', '刷新页面'], defaultId: 0, cancelId: 0 })
    if (response !== 1 || !tasks.has(id)) return
    await stopWorker(task)
    if (!tasks.has(id)) return
    if (!task.view || task.view.webContents.isDestroyed() || !task.targetId) {
      if (task.view && !task.view.webContents.isDestroyed()) {
        win.contentView.removeChildView(task.view)
        task.view.webContents.close({ waitForBeforeUnload: false })
      }
      task.stopped = false
      await createView(task)
      task.stopped = true
    } else {
      const url = task.view.webContents.getURL()
      await task.view.webContents.loadURL(allowedURL(url, task.account.platformId) ? url : platforms[task.account.platformId].url)
    }
    if (tasks.has(id)) update(task, { status: 'manual', detail: '页面已刷新，可手动操作或点击重新自动填写', warning: '' })
  } catch {
    if (tasks.has(id)) interruptTask(task, 'failed', '平台页面刷新失败，请检查网络后重试')
  } finally { task.reloading = false }
})
handle('close', async () => {
  const { response } = await dialog.showMessageBox(win, { message: '结束本次分发？', detail: '所有内嵌页面将关闭；尚未保存到平台的修改可能丢失。工作台草稿不受影响。', buttons: ['继续编辑', '结束分发'], defaultId: 0, cancelId: 0 })
  if (response === 1) closeAll()
  return response === 1
})

app.whenReady().then(async () => {
  if (!primaryInstance) return
  const portFile = path.join(app.getPath('userData'), 'DevToolsActivePort')
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0])
      if (port > 0) { endpoint = `http://127.0.0.1:${port}`; break }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  if (!endpoint) throw new Error('Electron 自动填写连接未就绪')
  win = new BrowserWindow({ width: 1440, height: 980, minWidth: 1000, minHeight: 700, title: '蔚蓝创作台', backgroundColor: '#f7f8fa', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), backgroundThrottling: false, sandbox: true, contextIsolation: true, nodeIntegration: false } })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { label: '工作台', submenu: [
      { label: '刷新工作台（保留平台任务）', accelerator: 'CmdOrCtrl+R', click: () => win.webContents.reload() },
      { label: '强制刷新工作台（保留平台任务）', accelerator: 'CmdOrCtrl+Shift+R', click: () => win.webContents.reloadIgnoringCache() },
      { role: 'toggleDevTools' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
    ] },
    { role: 'windowMenu' },
  ]))
  bindWorkbenchViewLifecycle(win.webContents)
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== new URL(workbenchURL).origin) event.preventDefault() })
  win.on('close', event => {
    if (!quitting && tasks.size) {
      event.preventDefault()
      dialog.showMessageBox(win, { message: '退出创作台？', detail: '将结束自动填写并关闭内嵌页面，未保存的平台修改可能丢失。', buttons: ['取消', '退出'], defaultId: 0, cancelId: 0 }).then(({ response }) => { if (response === 1) { quitting = true; closeAll(); win.close() } })
    }
  })
  win.on('closed', () => { closeAll(); for (const child of utilityWorkers) child.kill(); app.quit() })
  await win.loadURL(workbenchURL)
}).catch(error => { dialog.showErrorBox('创作台启动失败', error.message + '\n请先运行本地前端和后端服务。'); app.quit() })
app.on('second-instance', () => { win?.show(); win?.focus() })
app.on('window-all-closed', () => app.quit())

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { quitting = true; for (const task of tasks.values()) task.child?.kill(); for (const child of utilityWorkers) child.kill(); app.exit(0) })
