import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import unittest
import ast
import urllib.parse
# Load the pure extraction functions without starting the publishing queue.
source = Path(__file__).resolve().parent.parent / 'ext_api/__init__.py'
tree = ast.parse(source.read_text())
functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in ('_active_draft_view', '_extract_draft_cover')]
namespace = {'urllib': __import__('urllib')}
exec(compile(ast.Module(body=functions, type_ignores=[]), str(source), 'exec'), namespace)
_extract_draft_cover = namespace['_extract_draft_cover']

class DraftCoverTests(unittest.TestCase):
    def test_wide_to_portrait_fallback(self):
        fields = ['coverLandscape235', 'coverLandscape169', 'coverLandscape', 'coverPortrait', 'coverPortrait916']
        config = {key: {'stored_path': key + '.jpg'} for key in fields}
        for key in fields:
            self.assertEqual(_extract_draft_cover({'commonConfig': config}), key + '.jpg')
            del config[key]

    def test_old_ratio_and_active_video(self):
        data = {'version':2,'currentIndex':1,'videos':[{}, {'commonConfig': {
            'coverLandscape': {'ratio':'3:4','url':'portrait.jpg'},
            'coverLandscape169': {'url':'wide.jpg'},
        }}]}
        self.assertEqual(_extract_draft_cover(data),'wide.jpg')

    def test_first_frame_and_empty(self):
        self.assertEqual(_extract_draft_cover({'commonConfig':{'videoLandscape':{'id':42}}}), '/api/frame-image?material_id=42&seconds=0&thumbnail=1')
        self.assertEqual(_extract_draft_cover({}), '')
