import copy
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services import desktop_worker


class DesktopKuaishouTagsTests(unittest.TestCase):
    def prepare(self, tags, platform_id=4):
        snapshot = {'universalContent': {'tags': tags}, 'commonConfig': {}}
        before = copy.deepcopy(snapshot)
        module = SimpleNamespace(_KS_MAX_TAGS=4, KuaishouPlatform=lambda: object(), DouyinPlatform=lambda: object())
        with patch.object(desktop_worker, 'account_record', return_value=(5, platform_id, 'test.json', 'test')), \
             patch.object(desktop_worker, 'build_platform_kwargs', return_value={'files': ['video.mp4'], 'tags': tags}), \
             patch.object(desktop_worker.importlib, 'import_module', return_value=module), \
             patch.object(desktop_worker, 'emit') as emit:
            _, kwargs = desktop_worker.prepare(snapshot, 5)
        self.assertEqual(snapshot, before)
        return kwargs, emit

    def test_excess_tags_are_adapted_only_for_kuaishou_and_reported(self):
        kwargs, emit = self.prepare(['a', 'b', 'c', 'd', 'e'])
        self.assertEqual(kwargs['tags'], ['a', 'b', 'c', 'd'])
        self.assertIn('原有 5 个', emit.call_args.kwargs['warning'])

    def test_valid_tags_need_no_warning(self):
        for tags in ([], ['a'], ['a', 'b', 'c', 'd']):
            kwargs, emit = self.prepare(tags)
            self.assertEqual(kwargs['tags'], tags)
            emit.assert_not_called()

    def test_other_platform_keeps_all_tags(self):
        kwargs, emit = self.prepare(['a', 'b', 'c', 'd', 'e'], platform_id=3)
        self.assertEqual(len(kwargs['tags']), 5)
        emit.assert_not_called()
