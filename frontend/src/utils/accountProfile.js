// 仅选择首页展示账号，不修改发布账号或登录状态。
export function selectProfileAccount(accounts, savedId) {
  return accounts.find(account => String(account.id) === String(savedId))
    || accounts.find(account => account.type === 3 && account.status === '正常')
    || accounts.find(account => account.status === '正常')
    || accounts.find(account => account.type === 3)
    || accounts[0]
    || null
}
