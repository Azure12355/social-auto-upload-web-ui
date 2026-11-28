import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getRatioCover, saveRatioCover, coverRatioFields } from '../src/utils/coverRatios.js'
import { applyUniversalContent } from '../src/utils/universalPublish.js'

test('each ratio remains independent when edited and saved in a draft', () => {
  const config = {}
  for (const ratio of Object.keys(coverRatioFields)) saveRatioCover(config, ratio, { url: `${ratio}.jpg`, stored_path: `${ratio}.jpg` })
  saveRatioCover(config, '3:4', {url: 'edited.jpg'})
  const draft = applyUniversalContent({commonConfig:config, platformConfigs:{}, accountOverrides:{}, publishAccountIds:[1]}, {}, {'小红书':'xiaohongshu'}, [{id:1,platform:'小红书'}])
  const restored = JSON.parse(JSON.stringify(draft))
  for (const ratio of Object.keys(coverRatioFields)) {
    assert.equal(getRatioCover(restored.commonConfig,ratio).url,ratio==='3:4'?'edited.jpg':`${ratio}.jpg`)
    assert.deepEqual(restored.accountOverrides[1][coverRatioFields[ratio]], restored.commonConfig[coverRatioFields[ratio]])
  }
})
test('old copied cover does not appear as a different ratio', () => {
  assert.equal(getRatioCover({coverLandscape:{ratio:'3:4',url:'old.jpg'}},'4:3'), null)
})
