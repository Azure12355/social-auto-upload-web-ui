import unittest
from impl.douyin.profile_data import parse_profile, parse_section, parse_home_overview, WORK_METRICS, FAN_METRICS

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
