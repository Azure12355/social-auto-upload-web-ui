import ast
import asyncio
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import desktop_session as session


class DesktopSessionTests(unittest.TestCase):
    def tearDown(self):
        session._active = None

    def test_regular_uploader_is_unchanged(self):
        session.handoff_to_desktop()
        self.assertFalse(session.is_desktop_session())

    def test_desktop_handoff_cannot_fall_into_publish_or_exception_retry(self):
        session.configure('http://127.0.0.1:1234', 'about:blank#test')
        events = []
        with self.assertRaises(session.DesktopPrepared):
            try:
                session.handoff_to_desktop()
                events.append('publish')
            except Exception:
                events.append('retry-publish')
        self.assertEqual(events, [])

    def test_borrowed_cleanup_only_disconnects_driver(self):
        async def check():
            driver, context, page = AsyncMock(), AsyncMock(), object()
            browser = session.BorrowedBrowser(driver, context, page)
            borrowed = await browser.new_context(storage_state='not-read-by-python')
            self.assertIs(await borrowed.new_page(), page)
            await borrowed.storage_state(path='must-not-write.json')
            await borrowed.close()
            await browser.close()
            context.close.assert_not_called()
            context.storage_state.assert_not_called()
            context.add_cookies.assert_not_called()
            driver.stop.assert_awaited_once()
        asyncio.run(check())

    def test_cdp_targets_exact_page_and_uploads_from_local_disk(self):
        async def check():
            session.configure('http://127.0.0.1:1234', 'target-two')
            first = SimpleNamespace(set_default_timeout=lambda _: None, set_default_navigation_timeout=lambda _: None)
            second = SimpleNamespace(set_default_timeout=lambda _: None, set_default_navigation_timeout=lambda _: None)
            sessions = []
            async def cdp_for(page):
                cdp = AsyncMock()
                cdp.send.return_value = {'targetInfo': {'targetId': 'target-two' if page is second else 'target-one'}}
                sessions.append(cdp)
                return cdp
            context = SimpleNamespace(pages=[first, second], new_cdp_session=cdp_for)
            driver = AsyncMock()
            driver.chromium.connect_over_cdp.return_value = SimpleNamespace(contexts=[context])
            with patch('playwright.async_api.async_playwright', return_value=SimpleNamespace(start=AsyncMock(return_value=driver))):
                browser = await session.connect()
            self.assertIs(await browser.context.new_page(), second)
            driver.chromium.connect_over_cdp.assert_awaited_once_with('http://127.0.0.1:1234', is_local=True)
            for cdp in sessions:
                cdp.detach.assert_awaited_once()
            await browser.close()
        asyncio.run(check())

    def test_failed_field_warns_even_when_log_is_a_filling_event(self):
        import logging
        from services.desktop_worker import Progress
        record = logging.LogRecord('xiaohongshu', logging.WARNING, '', 0,
                                   '[封面] 封面上传失败: private-value', (), None)
        with patch('services.desktop_worker.emit') as emit:
            Progress().emit(record)
        events = [call.kwargs for call in emit.call_args_list]
        self.assertTrue(any('warning' in event for event in events))
        self.assertTrue(any(event.get('status') == 'filling' for event in events))
        self.assertNotIn('private-value', str(events))

    def test_each_video_flow_has_a_handoff_before_submission(self):
        impl = Path(__file__).resolve().parents[1] / 'impl'
        functions = {'xiaohongshu': '_upload_video_content', 'douyin': '_upload_one_video',
                     'kuaishou': '_upload_single', 'bilibili': '_upload_single_video', 'channels': '_do_upload'}
        for key, function in functions.items():
            tree = ast.parse((impl / key / 'platform.py').read_text())
            node = next(n for n in ast.walk(tree) if isinstance(n, ast.AsyncFunctionDef) and n.name == function)
            calls = [n for n in ast.walk(node) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == 'handoff_to_desktop']
            self.assertEqual(len(calls), 1, key)
            source = ast.get_source_segment((impl / key / 'platform.py').read_text(), node)
            self.assertLess(source.index('handoff_to_desktop()'), source.index('Click publish') if 'Click publish' in source else source.index('if _PUBLISH_DRY_RUN:'))


if __name__ == '__main__':
    unittest.main()
