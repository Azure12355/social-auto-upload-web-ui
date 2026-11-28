import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ext_api import _extract_draft_title


def test_universal_title_without_accounts():
    draft = {'version': 2, 'currentIndex': 0, 'videos': [{'universalContent': {'title': '  通用草稿  '}, 'platformConfigs': {}, 'publishAccountIds': []}]}
    assert _extract_draft_title(draft) == '通用草稿'


def test_old_platform_draft_title_remains_supported():
    assert _extract_draft_title({'platformConfigs': {'douyin': {'title': '原有草稿'}}}) == '原有草稿'
