import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import account_snapshot as snapshots
from impl.xiaohongshu.profile_data import parse_profile, parse_overview, METRICS

class ProfileTests(unittest.TestCase):
    def test_full_bio_and_account_id(self):
        data = parse_profile('蔚蓝\n小红书账号: 18181876342\nAI 工程师｜产品经理\n分享 AI Coding\n成长旅程起点，带着以下权益出发吧')
        self.assertEqual(data['platformAccountId'], '18181876342')
        self.assertEqual(data['description'], 'AI 工程师｜产品经理\n分享 AI Coding')

    def test_logged_out_is_not_empty_success(self):
        with self.assertRaises(ValueError):
            parse_profile('登录 小红书账号: \n')

    def test_metrics_keep_units_zero_and_missing_comparison(self):
        text = '笔记数据总览\n统计周期 08-15 至 09-13\n'
        text += '\n'.join(f'{label}\n{("2.4 万" if i == 0 else "0 %" if i == 2 else "0")}\n环比\n-' for i,label in enumerate(METRICS))
        data = parse_overview(text)
        self.assertEqual(len(data['metrics']), 12)
        self.assertEqual(data['metrics'][0]['value'], '2.4万')
        self.assertEqual(data['metrics'][2]['value'], '0%')
        self.assertEqual(data['metrics'][3]['value'], '0')
        self.assertEqual(data['metrics'][0]['change'], '-')

    def test_partial_overview_rejected(self):
        with self.assertRaises(ValueError):
            parse_overview('统计周期 09-07 至 09-13 曝光数 100 环比 +20%')

    def test_partial_sync_preserves_old_fields_and_period(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'test.db'
            with sqlite3.connect(path) as conn:
                conn.execute('CREATE TABLE user_info (id INTEGER PRIMARY KEY, userName TEXT, avatar TEXT, stats TEXT)')
                conn.execute("INSERT INTO user_info VALUES(1, '旧昵称', '旧头像', '[]')")
                conn.execute('CREATE TABLE account_snapshots(account_id INTEGER PRIMARY KEY, data TEXT)')
            with patch.object(snapshots, 'DB_PATH', path):
                snapshots.save_snapshot(1, {'description':'简介', 'avatar':'旧头像', 'analytics':{'7':{'metrics':[1]},'30':{'metrics':[2]}}, 'warnings':['旧警告']})
                data = snapshots.save_snapshot(1, {'avatar':'', 'stats':[], 'analytics':{'7':{'metrics':[3]}}})
                self.assertEqual(data['description'], '简介')
                self.assertEqual(data['avatar'], '旧头像')
                self.assertEqual(data['analytics']['30']['metrics'], [2])
                self.assertEqual(data['analytics']['7']['metrics'], [3])
                self.assertEqual(data['warnings'], [])
                self.assertTrue(data['syncedAt'])
                self.assertEqual(snapshots.read_snapshot(1), data)

if __name__ == '__main__':
    unittest.main()
