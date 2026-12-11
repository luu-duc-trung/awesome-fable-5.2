#!/usr/bin/env python3
"""Parse the Awesome Fable 5.2 English list into data/catalog.json.

Source of truth:
  - all/games.md, all/3d-worlds.md, all/web-and-tools.md,
    all/animation.md, all/video-demos.md  (every entry)
  - README.md  (featured "Most Loved", "Recent", and any highlight
    that the full files somehow omit)

works.json is used only to attach an added date when the URL matches.
The original Markdown files are not modified.
"""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[1]

CATEGORIES = [
    {
        "id": "games",
        "name": "Games",
        "file": "all/games.md",
        "live": True,
    },
    {
        "id": "worlds",
        "name": "3D Worlds & Scenes",
        "file": "all/3d-worlds.md",
        "live": True,
    },
    {
        "id": "tools",
        "name": "Web Pages & Tools",
        "file": "all/web-and-tools.md",
        "live": True,
    },
    {
        "id": "animation",
        "name": "Animation & Film",
        "file": "all/animation.md",
        "live": True,
    },
    {
        "id": "video",
        "name": "Video-only Demos",
        "file": "all/video-demos.md",
        "live": False,
    },
]

README_SECTIONS = {
    "most loved": "featured",
    "recent": "recent",
    "games": "games",
    "3d worlds": "worlds",
    "web pages": "tools",
    "animation": "animation",
    "video-only": "video",
}

TD_RE = re.compile(r"<td\b[^>]*>(.*?)</td>", re.S | re.I)
SUB_RE = re.compile(r"<sub\b[^>]*>(.*?)</sub>", re.S | re.I)
A_RE = re.compile(
    r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", re.S | re.I
)
IMG_RE = re.compile(
    r"<img\b[^>]*src=[\"']([^\"']+)[\"'][^>]*>", re.I
)
B_LINK_RE = re.compile(
    r"<b>\s*<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>\s*</b>",
    re.S | re.I,
)
TAG_RE = re.compile(r"<[^>]+>")

VERSION = "1.0.0"
UPDATED = "2026-12-11"


def clean(value: str) -> str:
    text = html.unescape(TAG_RE.sub("", value))
    text = text.replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def links_in(fragment: str) -> list[dict]:
    found = []
    for href, inner in A_RE.findall(fragment):
        if "<img" in inner.lower():
            continue
        label = clean(inner)
        if not label:
            continue
        found.append({"label": label, "url": html.unescape(href.strip())})
    return found


def text_outside_links(fragment: str) -> str:
    without = A_RE.sub(" ", fragment)
    return clean(without)


def tagline_from(description: str, limit: int = 148) -> str:
    description = description.strip()
    if not description:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", description, maxsplit=1)
    first = parts[0].strip()
    if len(first) <= limit:
        return first
    clipped = first[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:—-")
    return clipped + "…"


def parse_likes(meta_text: str) -> tuple[int, str]:
    match = re.search(r"♥\s*([\d.,]+)\s*(k)?", meta_text, re.I)
    if not match:
        return 0, ""
    raw = match.group(1)
    number = float(raw.replace(",", ""))
    if match.group(2):
        number *= 1000
        label = raw + "k"
    else:
        label = raw
    return int(round(number)), label


def normalize_url(url: str) -> str:
    url = html.unescape(url.strip())
    parts = urlsplit(url)
    host = parts.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    path = parts.path.rstrip("/") or ""
    return urlunsplit((parts.scheme.lower(), host, path, parts.query, ""))


def slugify(title: str) -> str:
    slug = title.lower()
    slug = slug.replace("&", " and ")
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = slug.strip("-")
    return slug[:80] or "work"


def is_prompt(label: str) -> bool:
    folded = label.lower()
    return "prompt" in folded or "✨" in label or "📝" in label


def is_source(label: str, url: str) -> bool:
    folded = label.lower().strip()
    if folded in {"source", "code", "repo", "repository", "github"}:
        return True
    if folded.startswith("source"):
        return True
    return False


def is_post_label(label: str) -> bool:
    folded = label.lower()
    return "video" in folded or folded == "post" or "▶" in label


def parse_cell(cell: str, category_id: str, live: bool) -> dict | None:
    image = IMG_RE.search(cell)
    title_match = B_LINK_RE.search(cell)
    if not image or not title_match:
        if clean(cell) == "":
            return None
        raise SystemExit("Entry cell is missing a title or preview:\n" + cell[:400])

    try_url = html.unescape(title_match.group(1).strip())
    title = clean(title_match.group(2))
    src = html.unescape(image.group(1)).strip()
    if src.startswith("http://") or src.startswith("https://"):
        preview = src
    else:
        preview_name = Path(src.split("?", 1)[0]).name
        preview = f"assets/gifs/{preview_name}" if preview_name else ""

    author = ""
    author_url = ""
    post_url = ""
    post_label = ""
    likes = 0
    likes_label = ""
    recent = False
    description_parts: list[str] = []
    prompt_url = ""
    prompt_label = ""
    sources: list[dict] = []
    extras: list[dict] = []

    for sub in SUB_RE.findall(cell):
        plain = clean(sub)
        outside = text_outside_links(sub)
        sub_links = links_in(sub)
        if "♥" in plain or "♥" in sub:
            recent = recent or ("🆕" in plain) or ("🆕" in sub)
            likes, likes_label = parse_likes(plain)
            for link in sub_links:
                if link["label"].startswith("@"):
                    author = link["label"].lstrip("@")
                    author_url = link["url"]
                elif is_post_label(link["label"]):
                    post_url = link["url"]
                    post_label = "Video" if "video" in link["label"].lower() or "▶" in link["label"] else "Post"
            if not author:
                handle = re.search(r"@([A-Za-z0-9_]+)", plain)
                if handle:
                    author = handle.group(1)
            continue

        if sub_links and not outside:
            for link in sub_links:
                if is_prompt(link["label"]):
                    prompt_url = link["url"]
                    prompt_label = link["label"]
                elif is_source(link["label"], link["url"]):
                    sources.append({"label": "Source", "url": link["url"]})
                else:
                    extras.append(link)
            continue

        if outside:
            description_parts.append(outside)

    description = " ".join(part for part in description_parts if part).strip()
    if "🆕" in cell and not recent:
        # The marker sometimes sits on its own before the meta line.
        recent = "🆕" in clean(cell)

    github_try = "github.com/" in try_url.lower()
    if github_try and not any(normalize_url(item["url"]) == normalize_url(try_url) for item in sources):
        sources.insert(0, {"label": "Source", "url": try_url})

    tags = []
    if recent:
        tags.append("New")
    if prompt_url:
        tags.append("Prompt")
    if sources:
        tags.append("Source")
    if not live:
        tags.append("Video")

    return {
        "title": title,
        "tagline": tagline_from(description),
        "description": description,
        "category": category_id,
        "tags": tags,
        "author": author,
        "authorUrl": author_url,
        "likes": likes,
        "likesLabel": likes_label,
        "tryUrl": try_url,
        "postUrl": post_url,
        "postLabel": post_label or ("Video" if post_url else ""),
        "sources": sources,
        "extras": extras,
        "promptUrl": prompt_url,
        "promptLabel": "Get the prompt" if prompt_url else "",
        "preview": preview,
        "recent": recent,
        "live": live,
    }


def parse_file(path: Path, category_id: str, live: bool) -> list[dict]:
    text = path.read_text(encoding="utf-8")
    cells = TD_RE.findall(text)
    works = []
    for cell in cells:
        item = parse_cell(cell, category_id, live)
        if item:
            works.append(item)
    if not works:
        raise SystemExit(f"No entries parsed from {path}")
    return works


def readme_entries(text: str) -> list[tuple[str, dict]]:
    """Return (flag_or_category, cell) pairs from README sections."""
    found = []
    parts = re.split(r"\n## ", text)
    for part in parts[1:]:
        heading = part.split("\n", 1)[0].lower()
        kind = None
        for needle, value in README_SECTIONS.items():
            if needle in heading:
                kind = value
                break
        if not kind:
            continue
        for cell in TD_RE.findall(part):
            found.append((kind, cell))
    return found


def load_added_dates() -> dict[str, str]:
    path = ROOT / "data" / "works.json"
    if not path.exists():
        return {}
    dates: dict[str, str] = {}
    for item in json.loads(path.read_text(encoding="utf-8")):
        url = item.get("url") or ""
        added = item.get("added") or ""
        if url and added:
            dates.setdefault(normalize_url(url), added)
    return dates


def main() -> None:
    works: list[dict] = []
    seen: dict[str, dict] = {}
    for category in CATEGORIES:
        batch = parse_file(ROOT / category["file"], category["id"], category["live"])
        for item in batch:
            key = normalize_url(item["tryUrl"])
            if key in seen:
                # Same experience listed twice. Keep both so nothing is dropped,
                # but disambiguate the later slug.
                item["duplicateOf"] = seen[key]["title"]
            else:
                seen[key] = item
            works.append(item)

    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    featured_rank = 0
    orphans = []
    for kind, cell in readme_entries(readme):
        live = True
        category_id = kind if kind in {c["id"] for c in CATEGORIES} else "games"
        if kind == "video":
            live = False
        parsed = parse_cell(cell, category_id, live)
        if not parsed:
            continue
        key = normalize_url(parsed["tryUrl"])
        current = seen.get(key)
        if current is None:
            orphans.append(parsed)
            parsed["category"] = category_id
            works.append(parsed)
            seen[key] = parsed
            current = parsed
        if kind == "featured":
            featured_rank += 1
            current["featured"] = True
            current["featuredRank"] = featured_rank
            if "Featured" not in current["tags"]:
                current["tags"].insert(0, "Featured")
        elif kind == "recent":
            current["recent"] = True
            if "New" not in current["tags"]:
                current["tags"].insert(0, "New")

    if orphans:
        print(f"Note: {len(orphans)} README entries were not in the full lists and were appended.")

    dates = load_added_dates()
    used_slugs: dict[str, int] = {}
    missing_previews = []
    for index, item in enumerate(works, start=1):
        base = slugify(item["title"])
        count = used_slugs.get(base, 0) + 1
        used_slugs[base] = count
        slug = base if count == 1 else f"{base}-{count}"
        item["id"] = f"{index:03d}"
        item["slug"] = slug
        item["order"] = index
        item["featured"] = bool(item.get("featured"))
        item["featuredRank"] = item.get("featuredRank") or 0
        item["added"] = dates.get(normalize_url(item["tryUrl"]), "")
        remote = item["preview"].startswith("http://") or item["preview"].startswith("https://")
        preview_path = ROOT / item["preview"]
        item["hasPreview"] = remote or preview_path.exists()
        if item["preview"] and not item["hasPreview"]:
            missing_previews.append(item["preview"])

    counts = {}
    for category in CATEGORIES:
        counts[category["id"]] = sum(1 for item in works if item["category"] == category["id"])

    catalog = {
        "meta": {
            "title": "Fable Shelf",
            "version": VERSION,
            "updated": UPDATED,
            "total": len(works),
            "counts": counts,
            "upstreamRepo": "https://github.com/fengyiqicoder/awesome-fable-5.2",
            "upstreamAuthor": "fengyiqicoder",
            "forkRepo": "https://github.com/luu-duc-trung/awesome-fable-5.2",
            "license": "CC0-1.0",
            "about": {
                "name": "Luu Duc Trung",
                "role": "Product Designer",
                "facebook": "https://fb.com/luuductrung",
                "facebookLabel": "fb.com/luuductrung",
                "x": "https://x.com/luu_duc_trung",
                "xLabel": "x.com/luu_duc_trung",
            },
        },
        "categories": [
            {"id": category["id"], "name": category["name"], "live": category["live"]}
            for category in CATEGORIES
        ],
        "works": works,
    }

    out = ROOT / "data" / "catalog.json"
    out.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    expected_cells = 0
    for category in CATEGORIES:
        expected_cells += len(TD_RE.findall((ROOT / category["file"]).read_text(encoding="utf-8")))
    nonempty = sum(
        1
        for category in CATEGORIES
        for cell in TD_RE.findall((ROOT / category["file"]).read_text(encoding="utf-8"))
        if clean(cell)
    )
    if len(works) < nonempty:
        raise SystemExit(f"Dropped entries: parsed {len(works)} but found {nonempty} non-empty cells")

    dated = sum(1 for item in works if item["added"])
    described = sum(1 for item in works if item["description"])
    print(f"Wrote {out.relative_to(ROOT)} — {len(works)} works")
    print("Counts:", counts)
    print(f"With descriptions: {described}")
    print(f"With added dates: {dated}")
    print(f"Featured: {sum(1 for item in works if item['featured'])}")
    print(f"Recent: {sum(1 for item in works if item['recent'])}")
    print(f"Missing preview files: {len(missing_previews)}")
    if missing_previews:
        print(" ", "\n  ".join(missing_previews[:12]))
    untitled = [item for item in works if not item["title"] or not item["tryUrl"]]
    if untitled:
        raise SystemExit(f"{len(untitled)} entries are missing a title or link")
    if featured_rank != 6:
        print(f"Warning: expected 6 featured works, found {featured_rank}", file=sys.stderr)


if __name__ == "__main__":
    main()
