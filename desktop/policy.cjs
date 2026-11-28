const platforms = {
  1: { name: '小红书', domains: ['xiaohongshu.com'], url: 'https://creator.xiaohongshu.com/publish/publish?source=official' },
  2: { name: '视频号', domains: ['weixin.qq.com', 'wx.qq.com'], url: 'https://channels.weixin.qq.com/platform/post/create' },
  3: { name: '抖音', domains: ['douyin.com'], url: 'https://creator.douyin.com/creator-micro/content/upload' },
  4: { name: '快手', domains: ['kuaishou.com'], url: 'https://cp.kuaishou.com/article/publish/video' },
  5: { name: 'B站', domains: ['bilibili.com'], url: 'https://member.bilibili.com/platform/upload/video/frame' },
}
function allowedURL(value, platformId) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password &&
      platforms[platformId]?.domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))
  } catch { return false }
}
function validateSnapshots(videos) {
  if (!Array.isArray(videos) || !videos.length || videos.length > 20) throw new Error('请选择 1–20 个视频')
  const jobs = []
  for (const snapshot of videos) {
    const ids = snapshot?.publishAccountIds
    if (!Array.isArray(ids) || !ids.length || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('请选择有效的发布账号')
    for (const accountId of new Set(ids)) jobs.push({ accountId, snapshot })
  }
  if (jobs.length > 40) throw new Error('单次分发最多支持 40 个账号任务')
  return jobs
}
function boundsWithin(bounds, width, height) {
  if (!bounds || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(bounds[key]))) throw new Error('无效的页面尺寸')
  const x = Math.max(0, Math.min(width, Math.round(bounds.x)))
  const y = Math.max(0, Math.min(height, Math.round(bounds.y)))
  return { x, y, width: Math.max(0, Math.min(width - x, Math.round(bounds.width))), height: Math.max(0, Math.min(height - y, Math.round(bounds.height))) }
}
module.exports = { platforms, allowedURL, validateSnapshots, boundsWithin }
