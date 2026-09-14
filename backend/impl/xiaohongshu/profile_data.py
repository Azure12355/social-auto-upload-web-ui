"""Parse the creator home page's visible core profile and overview metrics."""
import re
import asyncio
from datetime import datetime, timezone

METRICS = ("曝光数", "观看数", "封面点击率", "视频完播率", "点赞数", "评论数", "收藏数", "分享数", "净涨粉", "新增关注", "取消关注", "主页访客")

def parse_profile(text):
    match = re.search(r"小红书账号[:：]\s*([A-Za-z0-9_-]+)", text)
    if not match:
        raise ValueError("未读取到小红书账号，请检查登录状态后重试")
    tail = text[match.end():]
    # The home profile ends before the creator benefits / creation section.
    description = re.split(r"成长旅程起点|你已达成|新的创作", tail, maxsplit=1)[0].strip(" \n|｜")
    return {"platformAccountId": match[1], "description": description}

def parse_overview(text):
    section = text.split("笔记数据总览", 1)[-1].split("最新笔记", 1)[0]
    period = re.search(r"统计周期\s*(\d{2}-\d{2})\s*至\s*(\d{2}-\d{2})", section)
    metrics = []
    for label in METRICS:
        match = re.search(re.escape(label) + r"\s*([\d,.]+\s*[万亿%]?)\s*环比\s*([+−-]?[\d.]+%|--?|—)", section)
        if match:
            metrics.append({"name": label, "value": re.sub(r"\s+", "", match[1]), "change": match[2]})
    if not period or len(metrics) != len(METRICS):
        raise ValueError("小红书数据概览尚未加载完整")
    return {"period": f"{period[1]} 至 {period[2]}", "metrics": metrics}

async def collect_profile_data(page, stats):
    await page.get_by_text(re.compile(r"小红书账号[:：]\s*[A-Za-z0-9_-]+")).first.wait_for(timeout=15000)
    text = await page.locator("body").inner_text()
    data = parse_profile(text)
    current_stats = []
    for label, icon in (("关注数", "follow"), ("粉丝数", "user"), ("获赞与收藏", "like")):
        match = re.search(r"([\d,.]+)\s*([万亿]?)\s*" + label, text.split("小红书账号", 1)[0])
        if match:
            count = float(match[1].replace(',', '')) * {"": 1, "万": 10000, "亿": 100000000}[match[2]]
            current_stats.append({"NAME": label, "ICON": icon, "COUNT": int(count), "SORT": len(current_stats) + 1})
    data["stats"] = current_stats or stats
    analytics = {}
    warnings = []
    try:
        for days, label in ((7, "近7日"), (30, "近30日")):
            await page.get_by_text(label, exact=True).click()
            # Wait for the selected interval, not just the presence of old values.
            for attempt in range(20):
                await asyncio.sleep(0.5)
                try:
                    overview = parse_overview(await page.locator("body").inner_text())
                    start, end = overview["period"].split(" 至 ")
                    span = (datetime.strptime(end, "%m-%d") - datetime.strptime(start, "%m-%d")).days
                    if span < 0:
                        span += 365
                    if span == days - 1:
                        overview["syncedAt"] = datetime.now(timezone.utc).isoformat()
                        analytics[str(days)] = overview
                        break
                except ValueError:
                    pass
            else:
                warnings.append(f"近 {days} 日概览未加载完成")
    except Exception:
        warnings.append("数据概览暂时无法读取，已保留上次数据")
    finally:
        try:
            await page.get_by_text("近7日", exact=True).click(timeout=3000)
        except Exception:
            pass
    if analytics:
        data["analytics"] = analytics
    data["warnings"] = warnings
    return data
