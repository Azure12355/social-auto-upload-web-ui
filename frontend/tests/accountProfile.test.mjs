import test from 'node:test'
import assert from 'node:assert/strict'
import { selectProfileAccount } from '../src/utils/accountProfile.js'
const red = { id: 1, type: 1, status: '正常' }
const douyin = { id: 2, type: 3, status: '正常' }
const expired = { id: 3, type: 3, status: '异常' }
test('没有账号时显示空状态', () => assert.equal(selectProfileAccount([], null), null))
test('首次优先正常抖音账号', () => assert.equal(selectProfileAccount([red, expired, douyin], null), douyin))
test('记住选择，失效后仍保留账号名片', () => assert.equal(selectProfileAccount([red, expired, douyin], '3'), expired))
test('已选账号被删除时回退到正常抖音账号', () => assert.equal(selectProfileAccount([red, douyin], '99'), douyin))
test('无正常抖音时展示其他正常账号', () => assert.equal(selectProfileAccount([expired, red], null), red))
test('全部失效时保留已有账号', () => assert.equal(selectProfileAccount([expired], null), expired))
test('选择不会改写账号列表', () => {
  const accounts = [red, douyin]
  const snapshot = structuredClone(accounts)
  selectProfileAccount(accounts, '1')
  assert.deepEqual(accounts, snapshot)
})
