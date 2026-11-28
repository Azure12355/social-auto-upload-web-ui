"""Borrow an Electron page for preparation; never own or close its window."""

_active = None


class DesktopPrepared(BaseException):
    """Leave every uploader before its submit/retry loop, including broad excepts."""


def configure(endpoint, target_id):
    global _active
    _active = {'endpoint': endpoint, 'target_id': target_id}


def is_desktop_session():
    return _active is not None


def handoff_to_desktop():
    if is_desktop_session():
        raise DesktopPrepared()


class BorrowedContext:
    def __init__(self, context, page):
        self.context, self.page = context, page

    def __getattr__(self, name):
        return getattr(self.context, name)

    async def new_page(self):
        return self.page

    async def close(self):
        pass  # Electron owns the page and the account partition.

    async def grant_permissions(self, *args, **kwargs):
        pass  # Permissions remain controlled by Electron.

    async def storage_state(self, **kwargs):
        # Do not export other Electron partitions or overwrite the existing cookie file.
        return None


class BorrowedBrowser:
    def __init__(self, driver, context, page):
        self.driver = driver
        self.context = BorrowedContext(context, page)

    async def new_context(self, storage_state=None, **kwargs):
        return self.context

    async def close(self, **kwargs):
        # Stopping the Playwright connection does not send Browser.close to Electron.
        await self.driver.stop()


async def connect():
    from playwright.async_api import async_playwright
    driver = await async_playwright().start()
    try:
        browser = await driver.chromium.connect_over_cdp(_active['endpoint'], is_local=True)
        matches = []
        for context in browser.contexts:
            for page in context.pages:
                cdp = await context.new_cdp_session(page)
                try:
                    info = await cdp.send('Target.getTargetInfo')
                    if info['targetInfo']['targetId'] == _active['target_id']:
                        matches.append((context, page))
                finally:
                    await cdp.detach()
        if len(matches) != 1:
            raise RuntimeError('无法定位内嵌发布页面，请重新打开该账号')
        context, page = matches[0]
        page.set_default_timeout(30000)
        page.set_default_navigation_timeout(60000)
        return BorrowedBrowser(driver, context, page)
    except BaseException:
        await driver.stop()
        raise
