"""Private stdin/stdout bridge used only by the Electron main process."""
import asyncio
import importlib
import inspect
import json
import logging
import sqlite3
import sys
from types import SimpleNamespace
from pathlib import Path

from conf import BASE_DIR
from services import desktop_session
from services.draft_merge import build_platform_kwargs, merge_config

PLATFORMS = {
    1: ('xiaohongshu', 'XiaohongshuPlatform'), 2: ('channels', 'ChannelsPlatform'),
    3: ('douyin', 'DouyinPlatform'), 4: ('kuaishou', 'KuaishouPlatform'), 5: ('bilibili', 'BilibiliPlatform'),
}


def emit(**event):
    print('DESKTOP_EVENT:' + json.dumps(event, ensure_ascii=False), flush=True)


def account_record(account_id):
    with sqlite3.connect(str(BASE_DIR / 'db' / 'database.db')) as conn:
        row = conn.execute('SELECT id, type, filePath, userName FROM user_info WHERE id = ?', (account_id,)).fetchone()
    if not row or row[1] not in PLATFORMS:
        raise ValueError('该账号不支持桌面内嵌分发')
    return row


def prepare(snapshot, account_id):
    row = account_record(account_id)
    key, class_name = PLATFORMS[row[1]]
    common = snapshot.get('commonConfig') or {}
    merged = merge_config(common, (snapshot.get('platformConfigs') or {}).get(key),
                          (snapshot.get('platformOverrides') or {}).get(key),
                          (snapshot.get('accountOverrides') or {}).get(str(account_id)))
    if snapshot.get('editorTemplate') == 'universal' or snapshot.get('universalContent'):
        merged.update(snapshot.get('universalContent') or {})
    kwargs = build_platform_kwargs(merged, common, SimpleNamespace(file_path=row[2], platform=key))
    if not kwargs['files']:
        raise ValueError('草稿缺少可上传的视频文件')
    module = importlib.import_module(f'impl.{key}.platform')
    platform = getattr(module, class_name)()
    # Desktop only prepares content for review; keep the source draft unchanged.
    if key == 'kuaishou' and len(kwargs.get('tags') or []) > module._KS_MAX_TAGS:
        count = len(kwargs['tags'])
        kwargs['tags'] = kwargs['tags'][:module._KS_MAX_TAGS]
        emit(warning=f'快手话题上限为 {module._KS_MAX_TAGS} 个，已填写前 {module._KS_MAX_TAGS} 个（原有 {count} 个）；原草稿完整保留，请发布前核对')
    return platform, kwargs


class Progress(logging.Handler):
    def emit(self, record):
        # Only emit generic progress labels, never raw uploader logs/cookies/content.
        message = record.getMessage()
        if record.levelno >= logging.WARNING:
            emit(warning='平台部分设置可能未完成，请在发布前检查原页面')
        if any(message.startswith(prefix) for prefix in ('[填写', '[封面]', '[设置封面]', '[内容声明]', '[定时发布]')):
            emit(status='filling', detail='正在填写内容和平台设置')
        elif '正在上传视频' in message or '等待上传完成' in message:
            emit(status='uploading', detail='正在上传视频，请勿操作当前页面')


def main():
    request = json.load(sys.stdin)
    if request.get('action') == 'accounts':
        rows = [account_record(int(i)) for i in request['ids']]
        emit(accounts=[{'id': r[0], 'platformId': r[1], 'name': r[3]} for r in rows])
        return
    if request.get('action') == 'bootstrap':
        row = account_record(int(request['accountId']))
        cookie_path = Path(BASE_DIR / 'cookiesFile' / row[2])
        state = json.loads(cookie_path.read_text(encoding='utf-8')) if cookie_path.is_file() else {}
        emit(storage=state)
        return
    endpoint = request['endpoint']
    if not endpoint.startswith('http://127.0.0.1:'):
        raise ValueError('仅支持本机 Electron 会话')
    desktop_session.configure(endpoint, request['targetId'])
    platform, kwargs = prepare(request['snapshot'], int(request['accountId']))
    handler = Progress()
    logging.getLogger(platform.platform_key).setLevel(logging.INFO)
    # Existing platform loggers do not all propagate to root.
    for name in [platform.platform_key, 'backend.' + platform.platform_key]:
        logging.getLogger(name).addHandler(handler)
    logging.getLogger().addHandler(handler)
    emit(status='preparing', detail='正在打开平台发布页面')
    try:
        if inspect.iscoroutinefunction(platform.publish_video):
            asyncio.run(platform.publish_video(**kwargs))
        else:
            platform.publish_video(**kwargs)
    except desktop_session.DesktopPrepared:
        emit(status='ready', detail='自动填写已结束，请检查并在平台页面确认发布')
        return
    raise RuntimeError('未完成自动填写，请检查登录状态或在内嵌页面手动完成')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        logging.getLogger('backend').exception('Desktop preparation failed')
        # Platform exceptions can contain private form values. Keep them off IPC.
        emit(status='failed', detail='自动填写未完成：请检查登录、上传结果和必填项，可手动接管或重试')
        sys.exit(1)
