import asyncio
import threading
import unittest
from queue import Queue
from unittest.mock import AsyncMock
from services.embedded_login import embedded_login

class EmbeddedLoginTests(unittest.IsolatedAsyncioTestCase):
    async def test_browser_cleanup_on_failure_and_cancel(self):
        for error in (RuntimeError('load failed'), asyncio.CancelledError()):
            platform = AsyncMock()
            platform.platform_id = 3
            browser = platform.create_browser.return_value
            platform.create_context.side_effect = error
            with self.assertRaises(type(error)):
                await embedded_login(platform, Queue(), threading.Event(), 2)
            platform.create_browser.assert_awaited_once_with(headless=True)
            browser.close.assert_awaited_once()

class LoginDetectionTests(unittest.TestCase):
    def test_each_platform_accepts_its_home_and_rejects_login(self):
        from services.embedded_login import LOGIN_URLS, is_logged_in
        homes = {1:'https://creator.xiaohongshu.com/new/home', 2:'https://channels.weixin.qq.com/platform', 3:'https://creator.douyin.com/creator-micro/home', 4:'https://cp.kuaishou.com/profile', 5:'https://www.bilibili.com/'}
        for pid, home in homes.items():
            with self.subTest(platform=pid):
                self.assertTrue(is_logged_in(pid, home))
                self.assertFalse(is_logged_in(pid, LOGIN_URLS[pid]))
                self.assertFalse(is_logged_in(pid, 'https://example.com' + home.split('.com')[-1]))
                self.assertFalse(is_logged_in(pid, 'https://passport.bilibili.com/login?return=' + home))

class LoginSessionTests(unittest.IsolatedAsyncioTestCase):
    async def test_success_saves_original_account_and_closes_browser(self):
        from unittest.mock import patch
        for pid in range(1, 6):
            platform = AsyncMock()
            platform.platform_id = pid
            browser = platform.create_browser.return_value
            queue = Queue()
            with patch('services.embedded_login.prepare_login', new_callable=AsyncMock), patch('services.embedded_login.is_logged_in', return_value=True), patch('services.embedded_login.save_account', new_callable=AsyncMock) as save:
                await embedded_login(platform, queue, threading.Event(), 42)
                self.assertEqual(save.await_args.args[-1], 42)
                self.assertTrue(queue.empty())
                browser.close.assert_awaited_once()

    async def test_cancelled_session_does_not_save_account(self):
        from unittest.mock import patch
        platform = AsyncMock()
        platform.platform_id = 2
        cancelled = threading.Event()
        cancelled.set()
        with patch('services.embedded_login.prepare_login', new_callable=AsyncMock), patch('services.embedded_login.save_account', new_callable=AsyncMock) as save:
            await embedded_login(platform, Queue(), cancelled, 42)
            save.assert_not_awaited()
            platform.create_browser.return_value.close.assert_awaited_once()
