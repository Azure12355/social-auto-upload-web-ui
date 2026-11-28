"""Exercise the real route with a fake collector; no browser or live DB."""
import ast
import asyncio
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, Mock
from flask import Flask, request, jsonify

class RouteTests(unittest.TestCase):
    def setUp(self):
        source = Path(__file__).parents[1] / 'app.py'
        tree = ast.parse(source.read_text())
        node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'sync_profile')
        self.app = Flask(__name__)
        self.platform = Mock()
        self.platform.sync_profile = AsyncMock(return_value={'name':'蔚蓝','platformAccountId':'123'})
        self.cache = {}
        self.save = Mock(side_effect=lambda account_id, data: data)
        self.lock = threading.Lock()
        self.ns = dict(logger=Mock(), app=self.app, request=request, jsonify=jsonify, asyncio=asyncio, time=time, datetime=datetime,
            _get_account_record=lambda _: {'id':1,'type':1,'filePath':'test.json'}, get_platform=lambda _: self.platform,
            _profile_sync_lock=self.lock, _profile_attempts={}, read_snapshot=lambda _: self.cache, save_snapshot=self.save)
        exec(compile(ast.Module(body=[node], type_ignores=[]), str(source), 'exec'), self.ns)
        self.client = self.app.test_client()

    def test_success_and_repeat_refresh_do_not_duplicate_collection(self):
        self.assertEqual(self.client.post('/syncProfile',json={'id':1}).status_code,200)
        result = self.client.post('/syncProfile',json={'id':1}).get_json()
        self.assertTrue(result['cached'])
        self.assertEqual(self.platform.sync_profile.await_count,1)

    def test_empty_result_is_failure_without_overwriting_cache(self):
        self.platform.sync_profile.return_value = {'name':'','avatar':'','stats':[]}
        self.assertEqual(self.client.post('/syncProfile',json={'id':1}).status_code,502)
        self.save.assert_not_called()
        self.assertFalse(self.lock.locked())

    def test_timeout_is_reported_without_losing_saved_data(self):
        self.platform.sync_profile.side_effect = asyncio.TimeoutError()
        result = self.client.post('/syncProfile', json={'id': 1})
        self.assertEqual(result.status_code, 504)
        self.assertIn('超时', result.get_json()['msg'])
        self.save.assert_not_called()
        self.assertFalse(self.lock.locked())

    def test_busy_does_not_start_another_collector(self):
        self.lock.acquire()
        try:
            self.assertTrue(self.client.post('/syncProfile',json={'id':1}).get_json()['busy'])
            self.platform.sync_profile.assert_not_called()
        finally:
            self.lock.release()

    def test_force_bypasses_five_minute_cache_but_not_thirty_second_guard(self):
        self.cache = {'syncedAt':datetime.fromtimestamp(time.time()-60,timezone.utc).isoformat()}
        self.assertTrue(self.client.post('/syncProfile',json={'id':1}).get_json()['cached'])
        self.client.post('/syncProfile',json={'id':1,'force':True})
        self.assertEqual(self.platform.sync_profile.await_count,1)
        self.assertTrue(self.client.post('/syncProfile',json={'id':1,'force':True}).get_json()['cached'])

if __name__ == '__main__':
    unittest.main()
