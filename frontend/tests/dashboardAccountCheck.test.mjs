import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../src/views/Dashboard.vue', import.meta.url), 'utf8')
const handler = source.slice(source.indexOf('const handleBatchCheck ='), source.indexOf('// 账号统计数据'))
test('account checking reports real progress, blocks duplicate runs and continues after a failure', async () => {
  const updates = []
  let finishFirst
  const context = {
    checkResults:{value:[]}, computed:fn=>({get value(){return fn()}}),
    isChecking: {value:false}, checkDone:{value:0}, checkTotal:{value:0}, checkFailed:{value:0}, checkingName:{value:''},
    accountStore:{accounts:[{id:1,platform:'抖音',name:'A'},{id:2,platform:'小红书',name:'B'},{id:3,platform:'B站',name:'C'}], updateAccount:(...args)=>updates.push(args)},
    accountApi:{checkAccount:async id=>{
      if(id===1) return new Promise(resolve=>{finishFirst=resolve})
      if(id===2) throw new Error('network')
      return {code:200,data:{status:0}}
    }}, ElMessage:{success(){},warning(){}}
  }
  vm.createContext(context)
  const stats = source.slice(source.indexOf('const accountStats = computed'), source.indexOf('// 已接入平台列表'))
  vm.runInContext(handler + stats + '\nglobalThis.runCheck = handleBatchCheck; globalThis.stats = accountStats',context)
  const run = context.runCheck()
  assert.equal(context.isChecking.value,true)
  assert.equal(context.checkingName.value,'抖音 · A')
  assert.equal(context.checkDone.value,0)
  assert.equal(context.stats.value.normal,0)
  assert.equal(context.stats.value.abnormal,0)
  assert.equal(context.checkResults.value[0].state,'checking')
  assert.equal(context.checkResults.value[1].state,'waiting')
  await context.runCheck()
  finishFirst({code:200,data:{status:1}})
  await run
  assert.equal(context.checkDone.value,3)
  assert.equal(context.checkFailed.value,1)
  assert.equal(context.isChecking.value,false)
  assert.equal(updates.length,2)
  assert.equal(updates[0][1].status,'正常')
  assert.equal(updates[1][1].status,'异常')
  assert.equal(context.stats.value.normal,1)
  assert.equal(context.stats.value.abnormal,1)
  assert.equal(context.checkResults.value.map(item=>item.state).join(','),'normal,failed,abnormal')
  const rerun = context.runCheck()
  assert.equal(context.stats.value.normal,0)
  assert.equal(context.stats.value.abnormal,0)
  assert.equal(context.checkResults.value[1].state,'waiting')
  finishFirst({code:200,data:{status:0}})
  await rerun
  assert.equal(context.stats.value.normal,0)
  assert.equal(context.stats.value.abnormal,2)
})
