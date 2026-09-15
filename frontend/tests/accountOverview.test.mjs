import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeAccounts } from '../src/utils/accountOverview.js'
const stat = (NAME, COUNT) => ({ NAME, COUNT })
test('separates likes from likes and saves and sums each account once', () => {
 const result = summarizeAccounts([{ type: 1, stats: [stat('粉丝数', 120),stat('获赞与收藏',690)] }, { type: 3, stats:[stat('粉丝',350),stat('粉丝数',350),stat('获赞',1400)] }])
 assert.equal(result.totals.fans.total,470)
 assert.deepEqual(result.totals.likes,{total:1400,known:1})
 assert.deepEqual(result.totals.likesAndSaves,{total:690,known:1})
})
test('unknown differs from a reported zero and does not use legacy default fields', () => {
 const result = summarizeAccounts([{type:1,fans:0}, {type:1,stats:[stat('粉丝数',0)]}])
 assert.deepEqual(result.totals.fans,{total:0,known:1})
 assert.equal(result.platforms,1)
 assert.equal(result.groups[0].accounts,2)
})
test('handles units and skips invalid counts', () => {
 const result = summarizeAccounts([{type:1,stats:[stat('粉丝','1.2万')]},{type:'1',stats:[stat('粉丝','--')]},{type:3,stats:[stat('获赞',-1)]}])
 assert.equal(result.platforms,2)
 assert.deepEqual(result.totals.fans,{total:12000,known:1})
 assert.equal(result.totals.likes.known,0)
})
test('empty accounts have no invented totals',()=> {
 const result=summarizeAccounts([])
 assert.equal(result.accounts,0)
 assert.equal(result.totals.fans.known,0)
 assert.deepEqual(result.groups,[])
})

test('includes Channels followers without treating video counts as likes', () => {
 const result = summarizeAccounts([{type:2,platform:'视频号',stats:[stat('视频',34),stat('关注者',98)]}])
 assert.deepEqual(result.totals.fans,{total:98,known:1})
 assert.deepEqual(result.groups[0].fans,{total:98,known:1})
 assert.equal(result.totals.likes.known,0)
})
