"""Core creator metrics from the authenticated Douyin pages, without post details."""
import asyncio
import re
from datetime import datetime, timezone

HOME = 'https://creator.douyin.com/creator-micro/home'
DATA_CENTER = 'https://creator.douyin.com/creator-micro/data-center/operation'
WORK_METRICS = ('投稿量', '总播放量', '总点赞量', '总分享量', '总评论量', '5秒完播率', '2秒跳出率', '封面点击率', '平均播放时长')
FAN_METRICS = ('总粉丝量', '粉丝净增', '吸粉量', '脱粉量', '回访粉丝量')
NUMBER = r'[+\-]?\d[\d,.]*\s*(?:万|亿|%|s)?'

def parse_profile(text):
    match = re.search(r'抖音号[:：]\s*([A-Za-z0-9_.-]+)', text)
    if not match:
        raise ValueError('未读取到抖音号，请确认账号登录有效')
    tail = text[match.end():]
    boundary = re.search(r'关注\s*\d', tail)
    if not boundary:
        raise ValueError('抖音资料尚未加载完成')
    stats = []
    for label, icon in (('关注', 'follow'), ('粉丝', 'user'), ('获赞', 'like')):
        value = re.search(label + r'\s*(' + NUMBER + ')', tail[boundary.start():])
        if not value:
            raise ValueError('抖音基础统计尚未加载完整')
        count = re.sub(r'\s+', '', value[1]).replace(',', '')
        multiplier = 10000 if count.endswith('万') else 100000000 if count.endswith('亿') else 1
        stats.append({'NAME': label, 'ICON': icon, 'COUNT': int(float(count.rstrip('万亿')) * multiplier), 'SORT': len(stats)+1})
    return {'platformAccountId': match[1], 'description': tail[:boundary.start()].strip(), 'stats': stats}

def parse_section(text, heading, labels, days):
    section = text.split(heading, 1)[1]
    section = section.split('粉丝数据' if heading == '作品数据' else '数据指标说明', 1)[0]
    period = re.search(r'统计周期[:：]\s*(\d{4}-\d{2}-\d{2})\s*至\s*(\d{4}-\d{2}-\d{2})', section)
    if not period or (datetime.fromisoformat(period[2])-datetime.fromisoformat(period[1])).days != days-1:
        raise ValueError('统计时段尚未切换完成')
    metrics = []
    for label in labels:
        value = re.search(re.escape(label) + r'\s*(' + NUMBER + ')', section)
        if not value:
            raise ValueError(f'{heading}尚未加载完整')
        metrics.append({'name': label, 'value': re.sub(r'\s+', '', value[1])})
    return {'period': f'{period[1]} 至 {period[2]}', 'metrics': metrics}

def parse_home_overview(text, days):
    section = text.split('统计周期：', 1)[1].split('互动管理', 1)[0]
    period = re.search(r'(\d{4}\.\d{2}\.\d{2})\s*-\s*(\d{4}\.\d{2}\.\d{2})', section)
    if not period or (datetime.strptime(period[2], '%Y.%m.%d')-datetime.strptime(period[1], '%Y.%m.%d')).days != days-1:
        raise ValueError('首页统计时段尚未切换完成')
    value = re.search(r'主页访问量\s*(' + NUMBER + ')', section)
    if not value:
        raise ValueError('主页访问量尚未加载')
    return {'name': '主页访问量', 'value': re.sub(r'\s+', '', value[1])}

async def wait_parsed(page, parser):
    previous = None
    for _ in range(16):
        await asyncio.sleep(0.4)
        try:
            result = parser(await page.locator('body').inner_text())
            if result == previous:
                return result
            previous = result
        except (ValueError, IndexError):
            previous = None
    raise ValueError('数据尚未稳定，请稍后同步')

async def collect_profile_data(page):
    await page.get_by_text(re.compile(r'抖音号[:：]\s*[A-Za-z0-9_.-]+')).first.wait_for(timeout=15000)
    data = await wait_parsed(page, parse_profile)
    visits, analytics, warnings = {}, {}, []
    for days in (7, 30):
        try:
            await page.get_by_role('combobox').filter(has_text='时间').click(timeout=3000)
            await page.get_by_role('option').filter(has_text=f'近{days}日').click(timeout=3000)
            visits[days] = await wait_parsed(page, lambda text: parse_home_overview(text, days))
        except Exception:
            warnings.append(f'近 {days} 日主页访问量未取得')
    try:
        await page.goto(DATA_CENTER, wait_until='domcontentloaded', timeout=30000)
        await page.get_by_text('作品数据', exact=True).wait_for(timeout=10000)
        for days in (7, 30):
            try:
                # Work and fan sections have independent date controls.
                radios = page.get_by_role('radio', name=f'近{days}天', exact=True)
                await radios.nth(0).click(timeout=3000)
                work = await wait_parsed(page, lambda text: parse_section(text, '作品数据', WORK_METRICS, days))
                await radios.nth(1).click(timeout=3000)
                fans = await wait_parsed(page, lambda text: parse_section(text, '粉丝数据', FAN_METRICS, days))
                if work['period'] != fans['period']:
                    raise ValueError('作品和粉丝统计时段不一致')
                metrics = work['metrics'] + fans['metrics']
                if days == 7:
                    try:
                        text = (await page.locator('body').inner_text()).split('我的指标', 1)[0]
                        summary = parse_section(text, '数据总览', ('互动率', '完播率'), 7)
                        if summary['period'] == work['period']:
                            metrics.extend(summary['metrics'])
                    except (ValueError, IndexError):
                        warnings.append('近 7 日互动率和完播率未取得')
                if days in visits:
                    metrics.append(visits[days])
                analytics[str(days)] = {'period': work['period'], 'metrics': metrics, 'syncedAt': datetime.now(timezone.utc).isoformat(), 'source': '抖音创作者中心', 'updateNote': '作品和粉丝统计每日10点更新前一日数据；主页访问量每日12点更新。总粉丝量为统计截止日口径'}
            except Exception:
                warnings.append(f'近 {days} 日统计未完整取得，保留上次数据')
    except Exception:
        warnings.append('数据中心暂不可用，账号资料已采集')
    data.update(analytics=analytics, warnings=warnings)
    return data
