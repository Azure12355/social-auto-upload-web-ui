"""Kuaishou account data read from the creator platform's visible profile card."""
import re

HOME = 'https://cp.kuaishou.com/profile'
DATA_CENTER = 'https://cp.kuaishou.com/statistics/works'
PENDING = '数据中心已开通，请明天来查看数据'


def parse_profile(raw):
    if not raw.get('name'):
        raise ValueError('未读取到快手账号资料')
    values = {item['label']: item['value'] for item in raw.get('stats', [])}
    stats = []
    for label, icon in (('粉丝', 'user'), ('关注', 'follow'), ('获赞', 'like')):
        value = re.sub(r'[,\s]', '', str(values.get(label, '')))
        if not re.fullmatch(r'\d+(?:\.\d+)?[万亿]?', value):
            raise ValueError('快手账号统计尚未加载完整')
        scale = 10000 if value.endswith('万') else 100000000 if value.endswith('亿') else 1
        stats.append({'NAME': label, 'ICON': icon, 'COUNT': int(float(value.rstrip('万亿')) * scale), 'SORT': len(stats)+1})
    return {'name': raw['name'], 'avatar': raw.get('avatar', ''), 'description': raw.get('description', ''),
            'platformAccountId': re.sub(r'^快手号\s*[:：]?\s*', '', raw.get('accountId', '')).strip(), 'stats': stats}


async def collect_profile_data(page):
    await page.goto(HOME, wait_until='domcontentloaded', timeout=20000)
    await page.locator('.user-info-dpd').first.click(timeout=10000)
    card = page.locator('.user-info-popper .header-info-card')
    await card.wait_for(state='visible', timeout=8000)
    raw = await card.evaluate('''el => ({
        name: el.querySelector('.user-name')?.textContent.trim(),
        avatar: el.querySelector('.user-image')?.getAttribute('src') || '',
        description: el.querySelector('.user-desc')?.textContent.trim() || '',
        accountId: el.querySelector('.user-kwai-id')?.textContent.trim() || '',
        stats: [...el.querySelectorAll('.user-cnt__item')].map(item => ({
            label: item.querySelector('span')?.textContent.trim(),
            value: [...item.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()
        }))
    })''')
    data = parse_profile(raw)
    warnings = []
    if not data['platformAccountId']:
        warnings.append('快手后台未展示快手号')
    try:
        await page.goto(DATA_CENTER, wait_until='domcontentloaded', timeout=20000)
        await page.get_by_text(PENDING, exact=False).wait_for(timeout=6000)
        warnings.append('快手数据中心已开通，平台提示明天可查看统计；当前没有近期数据')
    except Exception:
        warnings.append('账号资料已更新；近期统计尚未接入')
    return {**data, 'warnings': warnings}
