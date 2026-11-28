import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyUniversalContent, emptyUniversalContent } from '../src/utils/universalPublish.js'

test('shared content survives a draft round trip and replaces selected account overrides', () => {
  const content = { ...emptyUniversalContent(), title: '共同标题', description: '共同描述', tags: ['日常'], isOriginal: true, scheduleTime: '2026-10-01 12:00:00' }
  const state = { commonConfig: { videoLandscape: {id: 8}, coverPortrait: { id: 9, ratio: '3:4' } }, platformOverrides: {douyin: {scheduleTime: '2026-12-01 12:00:00'}}, platformConfigs: { xiaohongshu: { aiContent: '无需声明' }, douyin: {} }, accountOverrides: { 1: {title: '旧标题', collectionId: 'a'}, 3: {title:'未选账号'} }, publishAccountIds: [1, 2] }
  const accounts = [{id:1,platform:'小红书'},{id:2,platform:'抖音'},{id:3,platform:'抖音'}]
  const mapping = {'小红书':'xiaohongshu','抖音':'douyin'}
  const saved = JSON.parse(JSON.stringify(applyUniversalContent(state, content, mapping, accounts)))
  assert.deepEqual(saved.universalContent, content)
  for (const id of [1, 2]) {
    assert.equal(saved.accountOverrides[id].title, content.title)
    assert.equal(saved.accountOverrides[id].isOriginal, true)
    assert.deepEqual(saved.accountOverrides[id].tags, ['日常'])
    assert.equal(saved.accountOverrides[id].coverPortrait.ratio, '3:4')
  }
  assert.equal(saved.accountOverrides[1].collectionId, 'a')
  assert.equal(saved.platformConfigs.xiaohongshu.aiContent, '无需声明')
  assert.equal(saved.accountOverrides[3].title, '未选账号')
  content.scheduleTime = ''
  content.tags.push('新话题')
  applyUniversalContent(saved, content, mapping, accounts)
  assert.equal(saved.accountOverrides[2].scheduleTime, '')
  assert.equal(saved.platformOverrides.douyin.scheduleTime, '')
  saved.accountOverrides[1].tags.push('单独修改')
  assert.deepEqual(saved.accountOverrides[2].tags, ['日常', '新话题'])
})

test('text-only draft retains shared content without selected accounts', () => {
  const state = {commonConfig:{}, platformConfigs:{}, accountOverrides:{}, publishAccountIds:[]}
  applyUniversalContent(state, {...emptyUniversalContent(), title:'待完成草稿'}, {}, [])
  assert.equal(JSON.parse(JSON.stringify(state)).universalContent.title, '待完成草稿')
})
