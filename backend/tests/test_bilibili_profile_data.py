import unittest
from impl.bilibili.profile_data import parse_count, parse_profile, parse_overview, METRICS


class BilibiliProfileTests(unittest.TestCase):
    def sample(self, days=7):
        return {'selected': f'近{days}天', 'text': f'更新至9月13日\n近{days}天播放量 总播放量',
                'cards': [{'name': name, 'value': '277' if name == '播放量' else '0', 'diff': '327'} for name in METRICS]
                    + [{'name': '总收益（元）', 'value': '99'}]}

    def test_actual_totals_not_deltas_or_income(self):
        data = parse_overview(self.sample(), 7)
        self.assertEqual(len(data['metrics']), 9)
        self.assertEqual(data['metrics'][0], {'name': '播放量', 'value': '277'})
        self.assertEqual(data['metrics'][1]['value'], '0')
        self.assertIn('更新至9月13日', data['period'])

    def test_wrong_period_and_missing_value_rejected(self):
        with self.assertRaises(ValueError):
            parse_overview(self.sample(7), 30)
        raw = self.sample()
        raw['cards'][0]['value'] = '--'
        with self.assertRaises(ValueError):
            parse_overview(raw, 7)
        raw = self.sample()
        raw['cards'].pop(0)
        with self.assertRaises(ValueError):
            parse_overview(raw, 7)

    def test_chart_must_match_selected_period(self):
        raw = self.sample()
        raw['selected'] = '近30天'
        with self.assertRaises(ValueError):
            parse_overview(raw, 30)

    def test_profile_and_units(self):
        raw = {'name': '测试创作者', 'description': '创作日记', 'avatar': '//i1.hdslb.com/test.jpg',
               'stats': [{'name': name, 'value': value} for name, value in
                         zip(('关注数', '粉丝数', '获赞数', '播放数'), ('1', '78', '126', '6,396'))]}
        result = parse_profile(raw, '12345')
        self.assertEqual(result['platformAccountId'], '12345')
        self.assertEqual(result['description'], '创作日记')
        self.assertEqual(result['stats'][-1]['COUNT'], 6396)
        self.assertTrue(result['avatar'].startswith('https://'))
        self.assertEqual(parse_count('1.2万'), 12000)
        self.assertEqual(parse_count('-2'), -2)
        with self.assertRaises(ValueError):
            parse_profile(raw, '')
        raw['stats'].pop()
        with self.assertRaises(ValueError):
            parse_profile(raw, '12345')
