import unittest
from impl.douyin.profile_data import parse_profile, parse_section, parse_home_overview, read_period_section, dismiss_home_tour, WORK_METRICS, FAN_METRICS
from unittest.mock import AsyncMock, Mock, patch

class DouyinProfileTests(unittest.TestCase):
    def test_profile(self):
        data = parse_profile('抖音号：test_creator\nAI 工程师\n分享设计\n关注\n48\n粉丝\n349\n获赞\n1.3万\n智能创作')
        self.assertEqual(data['platformAccountId'], 'test_creator')
        self.assertEqual(data['description'], 'AI 工程师\n分享设计')
        self.assertEqual([x['COUNT'] for x in data['stats']], [48,349,13000])
    def test_logged_out(self):
        with self.assertRaises(ValueError): parse_profile('请登录 抖音号：')
    def sample(self):
        return '作品数据\n统计周期：2026-09-07 至 2026-09-13\n' + '\n'.join(f'{label}\n{value}' for label,value in zip(WORK_METRICS,['4','9,323','210','11','0','22.14%','67.21%','38.77%','8.77s'])) + '\n粉丝数据\n统计周期：2026-08-15 至 2026-09-13\n' + '\n'.join(f'{label}\n{value}' for label,value in zip(FAN_METRICS,['350','206','221','15','147'])) + '\n数据指标说明'
    def test_independent_periods(self):
        text=self.sample()
        work=parse_section(text,'作品数据',WORK_METRICS,7)
        fans=parse_section(text,'粉丝数据',FAN_METRICS,30)
        self.assertEqual(work['metrics'][-1]['value'],'8.77s')
        self.assertEqual(work['metrics'][4]['value'],'0')
        self.assertNotEqual(work['period'],fans['period'])
        self.assertNotIn('change',work['metrics'][0])
        with self.assertRaises(ValueError): parse_section(text,'粉丝数据',FAN_METRICS,7)
    def test_incomplete(self):
        with self.assertRaises(ValueError): parse_section(self.sample().replace('8.77s','--'),'作品数据',WORK_METRICS,7)
    def test_visits(self):
        text='统计周期：2026.08.15-2026.09.13（每天12点更新）\n账号总览\n主页访问量\n955\n互动管理'
        self.assertEqual(parse_home_overview(text,30)['value'],'955')
        with self.assertRaises(ValueError): parse_home_overview(text,7)

class PeriodControlTests(unittest.IsolatedAsyncioTestCase):
    async def test_current_period_reads_without_requiring_radio_controls(self):
        text = DouyinProfileTests().sample()
        page = Mock()
        page.locator.return_value.inner_text = AsyncMock(return_value=text)
        with patch('impl.douyin.profile_data.asyncio.sleep', new=AsyncMock()):
            result = await read_period_section(page, '作品数据', WORK_METRICS, 7, 0)
        self.assertEqual(result['metrics'][0]['value'], '4')
        page.get_by_role.assert_not_called()
        page.get_by_text.assert_not_called()

    async def test_switch_uses_text_and_waits_for_matching_period(self):
        text = DouyinProfileTests().sample()
        updated = text.replace('2026-09-07 至 2026-09-13', '2026-08-15 至 2026-09-13')
        page = Mock()
        page.locator.return_value.inner_text = AsyncMock(side_effect=[text, text, updated, updated])
        page.get_by_text.return_value.nth.return_value.click = AsyncMock()
        with patch('impl.douyin.profile_data.asyncio.sleep', new=AsyncMock()):
            result = await read_period_section(page, '作品数据', WORK_METRICS, 30, 0)
        self.assertEqual(result['period'], '2026-08-15 至 2026-09-13')
        page.get_by_text.return_value.nth.assert_called_once_with(0)
        page.get_by_text.return_value.nth.return_value.click.assert_awaited_once()
        page.get_by_role.assert_not_called()

    async def test_new_home_tour_is_skipped_before_using_date_selector(self):
        page = Mock()
        skip = page.locator.return_value.get_by_role.return_value
        skip.count = AsyncMock(return_value=1)
        skip.last.is_visible = AsyncMock(return_value=True)
        skip.last.click = AsyncMock()
        page.locator.return_value.wait_for = AsyncMock()
        await dismiss_home_tour(page)
        skip.last.click.assert_awaited_once()
        page.locator.return_value.wait_for.assert_awaited_once_with(state='hidden', timeout=3000)

    async def test_no_tour_does_not_click_anything(self):
        page = Mock()
        skip = page.locator.return_value.get_by_role.return_value
        skip.count = AsyncMock(return_value=0)
        skip.last.click = AsyncMock()
        await dismiss_home_tour(page)
        skip.last.click.assert_not_awaited()
