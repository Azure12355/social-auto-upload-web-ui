"""Short-lived, cancellable QR login sessions for the dashboard dialog."""
import asyncio
import base64
import json
from urllib.parse import urlparse

LOGIN_URLS = {
    1: 'https://creator.xiaohongshu.com/',
    2: 'https://channels.weixin.qq.com/login.html',
    3: 'https://creator.douyin.com/',
    4: 'https://cp.kuaishou.com',
    5: 'https://passport.bilibili.com/login',
}


def is_logged_in(platform_id, url):
    parsed = urlparse(url)
    host, path = parsed.hostname, parsed.path
    if platform_id == 1:
        return host == 'creator.xiaohongshu.com' and path.startswith('/new/home')
    if platform_id == 2:
        return host == 'channels.weixin.qq.com' and path.startswith('/platform') and '/login' not in path
    if platform_id == 3:
        return host == 'creator.douyin.com' and path.startswith('/creator-micro/home')
    if platform_id == 4:
        return host == 'cp.kuaishou.com' and path.startswith(('/profile', '/rest/app', '/article/publish', '/article/manage'))
    if platform_id == 5:
        return host in ('www.bilibili.com', 'account.bilibili.com', 'member.bilibili.com') and 'login' not in path
    return False


async def prepare_login(page, platform_id):
    await page.goto(LOGIN_URLS[platform_id], timeout=45000)
    if platform_id == 1:
        from impl.xiaohongshu.platform import _XHS_LOGIN_SWITCH_SELECTOR
        await page.locator(_XHS_LOGIN_SWITCH_SELECTOR).click(timeout=15000)
    if platform_id == 4:
        await page.locator('button:has-text("立即登录"), a:has-text("立即登录")').first.click(timeout=15000)
    if platform_id == 4:
        await page.get_by_text('扫码登录', exact=True).first.click(timeout=15000)
    if platform_id == 3:
        scan = page.get_by_text('扫码登录', exact=True)
        if await scan.count() and await scan.first.is_visible():
            await scan.first.click()


async def save_account(platform, context, page, queue, account_id):
    from impl._utils import save_login_result, scrape_user_profile, scrape_tencent_profile, scrape_bilibili_profile
    pid = platform.platform_id
    if pid == 1:
        await platform._wait_login_settled(page)
    targets = {
        2: 'https://channels.weixin.qq.com/platform',
        4: 'https://cp.kuaishou.com/article/publish/video',
        5: 'https://account.bilibili.com/account/home',
    }
    if pid in targets:
        await page.goto(targets[pid], wait_until='domcontentloaded', timeout=30000)
    await save_login_result(
        context, page, platform_id=pid, platform_name=platform.platform_name,
        status_queue=queue, account_id=account_id, stats_fn=platform._login_stats_fn,
        scrape_fn={1: None, 2: scrape_tencent_profile, 5: scrape_bilibili_profile}.get(pid, scrape_user_profile),
    )


async def embedded_login(platform, queue, cancelled, account_id=None):
    if platform.platform_id not in LOGIN_URLS:
        raise ValueError('该平台暂未接入内置扫码登录')
    browser = await platform.create_browser(headless=True)
    try:
        context = await platform.create_context(browser)
        page = await context.new_page()
        await page.set_viewport_size({'width': 1440 if platform.platform_id == 4 else 1000, 'height': 900 if platform.platform_id == 4 else 760})
        await prepare_login(page, platform.platform_id)
        while not cancelled.is_set():
            if is_logged_in(platform.platform_id, page.url):
                await save_account(platform, context, page, queue, account_id)
                return
            # Only transmit the login screen, never the authenticated account page.
            clips = {
                1: {'x': 640, 'y': 195, 'width': 335, 'height': 400},
                2: {'x': 710, 'y': 256, 'width': 288, 'height': 398},
                4: {'x': 930, 'y': 142, 'width': 380, 'height': 416},
                5: {'x': 190, 'y': 190, 'width': 220, 'height': 290},
                3: {'x': 425, 'y': 190, 'width': 370, 'height': 515},
            }
            image = await page.screenshot(type='jpeg', quality=90, **({'clip': clips[platform.platform_id]} if platform.platform_id in clips else {}))
            queue.put(json.dumps({'status': 'qr', 'image': 'data:image/jpeg;base64,' + base64.b64encode(image).decode()}))
            await asyncio.sleep(2)
    finally:
        await browser.close()
