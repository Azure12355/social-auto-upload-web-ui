const { test } = require('node:test')
const assert = require('node:assert/strict')
const { platforms, allowedURL, validateSnapshots, boundsWithin } = require('../policy.cjs')
test('all five entry URLs are allowed, unrelated origins and schemes are denied', () => {
  for (const [id, platform] of Object.entries(platforms)) {
    assert.equal(allowedURL(platform.url, id), true)
    for (const url of ['http://creator.douyin.com', 'file:///etc/passwd', 'javascript:alert(1)', 'https://douyin.com.evil.test/', 'https://evil.test/?next=weixin.qq.com', 'https://user:secret@creator.douyin.com/']) assert.equal(allowedURL(url, id), false)
  }
  assert.equal(allowedURL('https://creator.douyin.com/', 1), false)
})
test('each video/account is a separate task, duplicates within a video removed', () => {
  const jobs = validateSnapshots([{ publishAccountIds: [1, 1, 2] }, { publishAccountIds: [1] }])
  assert.deepEqual(jobs.map(item => item.accountId), [1, 2, 1])
  for (const invalid of [null, [], [{ publishAccountIds: [] }], [{ publishAccountIds: ['1'] }], [{ publishAccountIds: [-1] }]]) assert.throws(() => validateSnapshots(invalid))
})
test('native view never extends outside the workbench window', () => {
  assert.deepEqual(boundsWithin({ x: 200, y: 100, width: 1000, height: 900 }, 1000, 700), { x: 200, y: 100, width: 800, height: 600 })
  assert.throws(() => boundsWithin({ x: NaN }, 1000, 700))
})
