import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from impl.kuaishou.platform import KuaishouPlatform


class ThumbnailFailureTests(unittest.IsolatedAsyncioTestCase):
    async def test_desktop_cover_failure_prevents_success_handoff(self):
        page = MagicMock()
        page.locator.return_value.first.hover = AsyncMock(side_effect=RuntimeError('page changed'))
        with patch('impl.kuaishou.platform.is_desktop_session', return_value=True):
            with self.assertRaisesRegex(RuntimeError, '视频封面未完成'):
                await KuaishouPlatform._set_thumbnail(page, 'cover.jpg')

    async def test_legacy_cover_failure_remains_non_fatal(self):
        page = MagicMock()
        page.locator.return_value.first.hover = AsyncMock(side_effect=RuntimeError('page changed'))
        with patch('impl.kuaishou.platform.is_desktop_session', return_value=False), \
             patch('impl.kuaishou.platform.logger') as logger:
            await KuaishouPlatform._set_thumbnail(page, 'cover.jpg')
        logger.warning.assert_called_once()


class TopicMatchingTests(unittest.IsolatedAsyncioTestCase):
    async def check_topic(self, suggestion, should_click):
        page = MagicMock()
        page.context.new_cdp_session = AsyncMock(return_value=MagicMock(send=AsyncMock()))
        page.keyboard.type = AsyncMock()
        page.keyboard.press = AsyncMock()
        dropdown = MagicMock(wait_for=AsyncMock())
        active = MagicMock(count=AsyncMock(return_value=1), is_visible=AsyncMock(return_value=True), click=AsyncMock())
        active.locator.return_value.first.text_content = AsyncMock(return_value=suggestion)
        page.locator.side_effect = [MagicMock(first=dropdown), MagicMock(first=active)]
        with patch('impl.kuaishou.platform.asyncio.sleep', new=AsyncMock()):
            await KuaishouPlatform()._input_tags(page, ['我在抖音学AI'])
        self.assertEqual(active.click.await_count, int(should_click))
        if not should_click:
            page.keyboard.press.assert_any_await('Escape')
            page.keyboard.press.assert_any_await('Space')

    async def test_similar_suggestion_does_not_replace_original_topic(self):
        await self.check_topic('我在抖音学本领', False)

    async def test_exact_suggestion_can_be_selected(self):
        await self.check_topic('我在抖音学AI', True)


if __name__ == '__main__':
    unittest.main()
