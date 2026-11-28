"""Read account totals and period metrics from Bilibili's rendered pages."""
import asyncio
import re
from datetime import datetime, timezone

DATA_CENTER = 'https://member.bilibili.com/platform/data-up/video/'
METRICS = ('播放量', '空间访客', '净增粉丝', '点赞', '收藏', '硬币', '评论', '弹幕', '分享')
PROFILE_METRICS = ('关注数', '粉丝数', '获赞数', '播放数')


def parse_count(value):
    text = re.sub(r'\s|,', '', str(value))
    if not re.fullmatch(r'-?\d+(?:\.\d+)?[万亿]?', text):
        raise ValueError('数据尚未加载完整')
    scale = 10000 if text.endswith('万') else 100000000 if text.endswith('亿') else 1
    return int(float(text.rstrip('万亿')) * scale)


def parse_profile(raw, uid):
    if not re.fullmatch(r'[1-9]\d*', str(uid)) or not raw.get('name'):
        raise ValueError('未读取到 B 站账号身份')
    values = {item['name']: item['value'] for item in raw.get('stats', [])}
    stats = []
    for label, icon in zip(PROFILE_METRICS, ('follow', 'user', 'like', 'play')):
        if label in values:
            stats.append({'NAME': label, 'COUNT': parse_count(values[label]), 'ICON': icon, 'SORT': len(stats) + 1})
    if len(stats) != len(PROFILE_METRICS):
        raise ValueError('B 站累计数据尚未加载完整')
    avatar = raw.get('avatar') or ''
    return {'name': raw['name'], 'avatar': 'https:' + avatar if avatar.startswith('//') else avatar,
            'description': raw.get('description', ''), 'platformAccountId': str(uid), 'stats': stats}


def parse_overview(raw, days):
    if raw.get('selected') != f'近{days}天' or f'近{days}天播放量' not in raw.get('text', ''):
        raise ValueError('B 站统计时段尚未切换完成')
    values = {item['name']: item['value'] for item in raw['cards'] if item['name'] in METRICS}
    if len(values) != len(METRICS):
        raise ValueError('B 站核心数据尚未加载完整')
    # Only the main .value is a period total; .diff-num is an absolute change.
    metrics = [{'name': label, 'value': str(parse_count(values[label]))} for label in METRICS]
    updated = re.search(r'更新至\s*\d+月\d+日', raw['text'])
    return {'period': f'近 {days} 天' + (f' · {updated[0]}' if updated else ''), 'metrics': metrics}


async def stable_read(reader, parser):
    previous = None
    for _ in range(16):
        await asyncio.sleep(0.4)
        try:
            result = parser(await reader())
            if result == previous:
                return result
            previous = result
        except (ValueError, KeyError):
            previous = None
    raise ValueError('B 站数据尚未稳定，请稍后重试')


async def collect_profile_data(page):
    cookies = await page.context.cookies('https://www.bilibili.com')
    uid = next((c['value'] for c in cookies if c['name'] == 'DedeUserID'), '')
    if not re.fullmatch(r'[1-9]\d*', uid):
        raise ValueError('B 站登录凭证缺少 UID，请重新登录')
    await page.goto(f'https://space.bilibili.com/{uid}', wait_until='domcontentloaded', timeout=20000)
    await page.locator('.nickname').first.wait_for(timeout=10000)

    async def read_profile():
        return await page.evaluate('''() => ({
            name: document.querySelector('.nickname')?.textContent.trim(),
            avatar: document.querySelector('.space-avatar img')?.getAttribute('src'),
            description: document.querySelector('input.editable-input')?.value || '',
            stats: [...document.querySelectorAll('.nav-statistics__item')].map(el => ({
                name: el.querySelector('.nav-statistics__item-text')?.textContent.trim(),
                value: el.querySelector('.nav-statistics__item-num')?.textContent.trim()
            }))
        })''')

    data = await stable_read(read_profile, lambda raw: parse_profile(raw, uid))
    analytics, warnings = {}, []
    try:
        await page.goto(DATA_CENTER, wait_until='domcontentloaded', timeout=20000)
        frame = page.frame_locator('iframe[src*="data-center-web"]')
        await frame.locator('.item-cell .value').first.wait_for(timeout=10000)
        menu = frame.locator('.pop-menu').first

        async def read_overview():
            return await frame.locator('body').evaluate('''body => ({
                selected: body.querySelector('.pop-menu .select .text')?.textContent.trim(),
                text: body.innerText,
                cards: [...body.querySelectorAll('.item-cell')].map(el => ({
                    name: el.querySelector('.title')?.textContent.trim(),
                    value: el.querySelector('.value')?.textContent.trim()
                }))
            })''')

        for days in (7, 30):
            try:
                if (await menu.locator('.select .text').inner_text()).strip() != f'近{days}天':
                    await menu.locator('.select').click(timeout=3000)
                    await menu.locator('.selection').filter(has_text=re.compile(rf'^\s*近{days}天\s*$')).click(timeout=3000)
                overview = await stable_read(read_overview, lambda raw: parse_overview(raw, days))
                analytics[str(days)] = {**overview, 'syncedAt': datetime.now(timezone.utc).isoformat(),
                    'source': 'B 站创作中心', 'updateNote': '以平台更新日期为准；累计获赞包含视频、动态和专栏，与本期视频点赞口径不同。'}
            except Exception:
                warnings.append(f'近 {days} 日统计未完整取得，保留上次数据')
    except Exception:
        warnings.append('B 站数据中心暂不可用，账号资料已采集')
    return {**data, 'analytics': analytics, 'warnings': warnings}
