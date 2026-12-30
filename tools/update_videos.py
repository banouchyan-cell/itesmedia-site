"""Թարմացնում է նախագծերի վիդեոները YouTube-ից։

Գործարկել կայքի թղթապանակից.
    py -3.12 tools/update_videos.py

Կարդում է content.js-ի projects ցանկի փլեյլիստները, YouTube-ի RSS-ից
վերցնում յուրաքանչյուրի վերջին 6 թողարկումները և գրում videos.js-ում։
"latest"-ը ալիքի վերջին մեծ վիդեոներն ու եթերներն են (առանց Shorts-երի),
"shorts"-ը՝ «Հակիրճ» շարքի ռիլերը, SHORTS_FROM-ից սկսած։
"""
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

PER_PROJECT = 6
PER_SHORTS = 12  # 5-ը կարող է «Վերջինները»-ում լինել, հաջորդները՝ «Հակիրճ»-ում
CHANNEL = "UCE1Jzf_Xcv3FBA0CqJ-5KfQ"  # youtube.com/@ites_media
# YouTube-ի պատրաստի ցանկերը՝ մեծ վիդեոներ, եթերներ, Shorts
LONG, LIVE, SHORTS = (f"playlist_id={p}{CHANNEL[2:]}" for p in ("UULF", "UULV", "UUSH"))
SHORTS_FROM = "2026-12-20"  # սրանից հին Shorts-երը վերնագիր չունեն
ROOT = Path(__file__).resolve().parent.parent
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


def playlist_ids():
    src = (ROOT / "content.js").read_text(encoding="utf-8")
    block = src[src.index("projects:"):src.index("]", src.index("projects:"))]
    return re.findall(r'id:\s*"([\w-]+)"', block)


def previous():
    """Նախորդ videos.js-ը. եթե YouTube-ը չպատասխանի, հինը մնում է։"""
    try:
        src = (ROOT / "videos.js").read_text(encoding="utf-8")
        return json.loads(src[src.index("{"):src.rindex("}") + 1])
    except (OSError, ValueError):
        return {}


def fetch(query):
    url = f"https://www.youtube.com/feeds/videos.xml?{query}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        root = ET.fromstring(r.read())
    items = []
    for e in root.findall("a:entry", NS):
        items.append({
            "id": e.find("yt:videoId", NS).text,
            "title": e.find("a:title", NS).text,
            "date": e.find("a:published", NS).text[:10],
        })
    items.sort(key=lambda v: v["date"], reverse=True)
    return items


def latest():
    return sorted(fetch(LONG) + fetch(LIVE), key=lambda v: v["date"], reverse=True)


def shorts():
    return [v for v in fetch(SHORTS) if v["date"] >= SHORTS_FROM]


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    out, old = {}, previous()
    for pid in ["latest", "shorts", *playlist_ids()]:
        try:
            special = {"latest": latest, "shorts": shorts}.get(pid)
            out[pid] = (special() if special else fetch(f"playlist_id={pid}"))[:PER_SHORTS if pid == "shorts" else PER_PROJECT]
            print(f"{pid}: {len(out[pid])} վիդեո")
        except Exception as ex:  # keep going if one playlist fails
            print(f"{pid}: ՍԽԱԼ {ex}", file=sys.stderr)
            out[pid] = old.get(pid, [])
    js = "// Ավտոմատ ստեղծված է tools/update_videos.py-ով, ձեռքով մի փոխիր։\nwindow.VIDEOS = " + \
         json.dumps(out, ensure_ascii=False, indent=1) + ";\n"
    (ROOT / "videos.js").write_text(js, encoding="utf-8")
    print("videos.js թարմացված է")


if __name__ == "__main__":
    main()
