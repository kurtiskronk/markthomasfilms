#!/usr/bin/env python3
"""Generate the supplemental Mark Thomas Films video sitemap from published pages."""
import argparse
import concurrent.futures
from datetime import datetime
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

BASE = "https://www.markthomasfilms.com"
SM = "http://www.sitemaps.org/schemas/sitemap/0.9"
VID = "http://www.google.com/schemas/sitemap-video/1.1"
ET.register_namespace("", SM)
ET.register_namespace("video", VID)
ROOT = Path(__file__).resolve().parents[1]
# Known removed uploads; a replacement video with a different ID can qualify.
EXCLUDED_VIMEO_IDS = {"1225352791", "1225595539", "1225670781"}

def clean(value):
    return " ".join((value or "").split())

def text_metadata(value):
    """Normalize double-encoded Squarespace text without changing URL metadata."""
    value = html.unescape(html.unescape(value or ""))
    value = re.sub(r"<(?:/?[A-Za-z][A-Za-z0-9]*\b[^>]*|!--[\s\S]*?--)>", " ", value)
    return clean(value)

def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "MTF-VideoSitemap/1.0"}), timeout=25) as response:
                return response.read().decode("utf-8"), response.geturl(), response.headers.get("X-Robots-Tag", "")
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)

def film_url(url):
    u = urlsplit(url)
    return (u.scheme == "https" and u.netloc == "www.markthomasfilms.com"
            and not u.query and not u.fragment
            and bool(re.fullmatch(r"/films/(?!tag/?$|category/?$)[^/]+/?", u.path)))

def discover(xml):
    root = ET.fromstring(xml)
    if root.tag != f"{{{SM}}}urlset":
        raise ValueError("Unexpected source sitemap format")
    records = {}
    for item in root.findall(f"{{{SM}}}url"):
        url = item.findtext(f"{{{SM}}}loc", "").strip()
        if film_url(url):
            records[url] = item.findtext(f"{{{SM}}}lastmod", "").strip()
    if not records:
        raise ValueError("No individual film URLs found")
    return records

def retired_titles(source):
    block = re.search(r"\bconst\s+retiredTitles\s*=\s*\[([\s\S]*?)\];", source)
    if not block:
        raise ValueError("Cannot locate retiredTitles")
    titles = re.findall(r"'((?:\\.|[^'\\])*)'", block.group(1))
    if not titles:
        raise ValueError("Retired film list unexpectedly empty")
    return {clean(x.replace("\\'", "'")).lower() for x in titles}

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.canonical = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            for key in ("name", "property", "itemprop"):
                if a.get(key) and a.get("content"):
                    self.meta.setdefault(a[key].lower(), clean(a["content"]))
                    if key == "name" and a[key].lower() == "description":
                        self.meta["named-description"] = a["content"]
        elif tag == "link" and "canonical" in (a.get("rel") or "").lower().split():
            self.canonical = a.get("href") or ""


def approved_native_replacements(source):
    """Use the same exact route/title/original/approved map as the visitor guard."""
    block = re.search(r"\bconst\s+approvedNativeReplacements\s*=\s*new Map\((\[[\s\S]*?\])\);", source)
    if not block:
        raise ValueError("Cannot locate approvedNativeReplacements")
    rows = json.loads(block.group(1))
    approved = {}
    approved_ids = set()
    for row in rows:
        if not isinstance(row, list) or len(row) != 2:
            raise ValueError("Invalid approved replacement row")
        path, values = row
        if (not isinstance(path, str) or not film_url(BASE + path)
                or not isinstance(values, list) or len(values) != 4
                or not all(isinstance(v, str) and v for v in values)):
            raise ValueError("Invalid approved replacement identity")
        title, old_block, old_id, new_id = values
        if (not old_block.startswith("block-") or not old_id.isdigit()
                or not new_id.isdigit() or old_id == new_id
                or path in approved or path.endswith("/") or new_id in approved_ids
                or new_id in EXCLUDED_VIMEO_IDS):
            raise ValueError("Duplicate or malformed approved replacement")
        approved[path] = (title, old_block, old_id, new_id)
        approved_ids.add(new_id)
    if not approved:
        raise ValueError("Approved replacement map unexpectedly empty")
    return approved


def player_url(src):
    """Accept Vimeo HTTPS player URLs only, never generic links or lookalikes."""
    try:
        u = urlsplit(src or "")
        if (u.scheme != "https" or u.netloc != "player.vimeo.com"
                or not re.fullmatch(r"/video/\d+", u.path)):
            return None
        hashes = parse_qs(u.query).get("h", [])
        if len(set(hashes)) > 1:
            return None
        h = hashes[0] if hashes else ""
        if h and not re.fullmatch(r"[A-Za-z0-9_-]+", h):
            return None
        return urlunsplit(("https", u.netloc, u.path, urlencode({"h": h}) if h else "", ""))
    except (ValueError, TypeError):
        return None


class NativeMarkup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.iframes = []

    def handle_starttag(self, tag, attrs):
        if tag == "iframe":
            sources = [value for key, value in attrs if key == "src"]
            self.iframes.append(sources[0] if len(sources) == 1 else None)

    handle_startendtag = handle_starttag


class NativeFilmBlocks(HTMLParser):
    """Read Squarespace native lazy video wrappers in the actual film content."""
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
            "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.contents = 0
        self.blocks = []
        self.extra_players = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = set((a.get("class") or "").split())
        in_content = any(x[1] for x in self.stack)
        block = next((x[2] for x in reversed(self.stack) if x[2] is not None), None)
        if "blog-item-content" in classes:
            self.contents += 1
            in_content = True
        if in_content and "sqs-block-video" in classes:
            block = dict(id=a.get("id"), native=a.get("data-sqsp-block") == "video",
                         wrappers=[], iframes=[])
            self.blocks.append(block)
        if in_content:
            if "sqs-video-wrapper" in classes:
                if block is None:
                    self.extra_players = True
                else:
                    block["wrappers"].append((a.get("data-provider-name"), a.get("data-html")))
            if tag == "iframe":
                if block is not None:
                    block["iframes"].append(a.get("src"))
                elif re.search(r"(?:vimeo\.com|youtube\.com|youtu\.be)", a.get("src") or ""):
                    self.extra_players = True
            elif tag == "video" and block is None:
                self.extra_players = True
        if tag not in self.VOID:
            self.stack.append((tag, in_content, block))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break


def native_block_player(block):
    if not block["native"] or not block["id"] or len(block["wrappers"]) != 1:
        return None
    provider, markup = block["wrappers"][0]
    if provider != "Vimeo" or not markup:
        return None
    parsed = NativeMarkup()
    parsed.feed(markup)
    if len(parsed.iframes) != 1:
        return None
    player = player_url(parsed.iframes[0])
    if not player or len(block["iframes"]) > 1:
        return None
    # A hydrated iframe, if present, must agree with the serialized identity.
    if any(player_url(src) != player for src in block["iframes"]):
        return None
    return player


def approved_native_player(raw, headline, expected):
    title, old_block_id, old_video_id, approved_video_id = expected
    if headline != title:
        return None
    parsed = NativeFilmBlocks()
    parsed.feed(raw)
    if parsed.contents != 1 or parsed.extra_players or len(parsed.blocks) != 2:
        return None
    original = []
    approved = []
    for block in parsed.blocks:
        player = native_block_player(block)
        if not player:
            return None
        video_id = urlsplit(player).path.rsplit("/", 1)[-1]
        if block["id"] == old_block_id and video_id == old_video_id:
            original.append(player)
        elif block["id"] != old_block_id and video_id == approved_video_id:
            approved.append(player)
        else:
            return None
    if len(original) != 1 or len(approved) != 1:
        return None
    return approved[0]


def extract(raw, url, retired, approved=None):
    p = Metadata()
    p.feed(raw)
    m = p.meta
    headline = text_metadata(m.get("headline", ""))
    approved = approved or {}
    expected = approved.get(urlsplit(url).path.rstrip("/"))
    if not headline:
        if expected:
            return "approved-native-mismatch", None
        raise ValueError("Missing headline; cannot check retirement list")
    if not expected and clean(headline).lower() in retired:
        return "retired", None
    if any(re.search(r"\b(?:noindex|none)\b", m.get(k, ""), re.I) for k in ("robots", "googlebot", "bingbot")):
        return "noindex", None
    canonical = p.canonical or m.get("og:url", "")
    if not film_url(canonical) or canonical.rstrip("/") != url.rstrip("/"):
        if expected:
            return "approved-native-mismatch", None
        raise ValueError(f"Unexpected canonical: {canonical}")
    if expected:
        player = approved_native_player(raw, headline, expected)
        if not player:
            return "approved-native-mismatch", None
    else:
        # Squarespace serializes iframe markup inside HTML attributes.
        decoded = html.unescape(html.unescape(raw)).replace("\\/", "/").replace("\\u0026", "&")
        found = re.findall(r'https://player\.vimeo\.com/video/\d+(?:\?[^\s"\'<>\\]+)?', decoded)
        players = {}
        for player in found:
            u = urlsplit(player)
            h = parse_qs(u.query).get("h", [""])[0]
            hashes = players.setdefault(u.path, set())
            if h:
                hashes.add(h)
        if not players:
            return "no-vimeo-player", None
        if any(path.rsplit("/", 1)[-1] in {row[3] for row in approved.values()} for path in players):
            return "approved-player-wrong-route", None
        if len(players) != 1:
            raise ValueError(f"Multiple Vimeo players: {list(players)}")
        path, hashes = next(iter(players.items()))
        if len(hashes) > 1:
            raise ValueError("Conflicting Vimeo privacy hashes")
        if path.rsplit("/", 1)[-1] in EXCLUDED_VIMEO_IDS:
            return "removed-vimeo-upload", None
        player = urlunsplit(("https", "player.vimeo.com", path, urlencode({"h": next(iter(hashes))}) if hashes else "", ""))
    title = re.sub(r"\s*[—–|]\s*Mark Thomas Films\s*$", "", text_metadata(m.get("og:title")) or headline, flags=re.I)
    description = text_metadata(m.get("named-description") or m.get("description") or m.get("og:description", ""))
    thumb = urlsplit(m.get("og:image") or m.get("thumbnailurl", ""))
    if not title or not description or thumb.scheme not in ("http", "https") or not thumb.netloc:
        raise ValueError("Missing required video metadata")
    record = dict(url=canonical, title=title, description=description[:2048],
                  thumbnail=urlunsplit(("https", thumb.netloc, thumb.path, thumb.query, "")),
                  player=player)
    # The restored native page has an authoritative local modification date;
    # Squarespace sitemap entries can lag a newly saved film. Other records
    # retain the existing sitemap lastmod behavior.
    if expected and m.get("datemodified"):
        try:
            modified = datetime.fromisoformat(m["datemodified"].replace("Z", "+00:00"))
            if modified.tzinfo is not None:
                record["lastmod"] = modified.date().isoformat()
        except ValueError:
            pass
    return "candidate", record

def oembed_player(markup, original):
    u = urlsplit(original)
    decoded = html.unescape(html.unescape(markup or "")).replace("\\/", "/").replace("\\u0026", "&")
    candidates = re.findall(r'https://player\.vimeo\.com/video/\d+(?:\?[^\s"\'<>\\]+)?', decoded)
    for candidate in candidates:
        p = urlsplit(candidate)
        if p.path != u.path:
            continue
        h = parse_qs(p.query).get("h", [""])[0]
        if re.fullmatch(r"[A-Za-z0-9_-]+", h):
            existing = parse_qs(u.query).get("h", [""])[0]
            if existing and existing != h:
                continue
            return {"player": urlunsplit(("https", "player.vimeo.com", u.path, urlencode({"h": h}), ""))}
    return {}

def vimeo_metadata(record):
    """Fetch only the date/runtime from Vimeo's documented oEmbed API."""
    player = urlsplit(record["player"])
    video_id = player.path.rsplit("/", 1)[-1]
    privacy_hash = parse_qs(player.query).get("h", [""])[0]
    video_url = "https://vimeo.com/" + video_id + ("/" + privacy_hash if privacy_hash else "")
    endpoint = "https://vimeo.com/api/oembed.json?" + urlencode({"url": video_url})
    request = Request(endpoint, headers={"User-Agent": "MTF-VideoSitemap/1.0",
                                         "Referer": BASE + "/"})
    with urlopen(request, timeout=10) as response:
        data = json.load(response)
    if str(data.get("video_id")) != video_id:
        raise ValueError("Vimeo returned a different video ID")
    result = {"oembed_player_checked": True}
    # The source page may omit a privacy hash that Vimeo supplies in its
    # own oEmbed HTML. Only adopt a hash for the same verified video ID.
    result.update(oembed_player(data.get("html", ""), record["player"]))
    date = data.get("upload_date")
    if isinstance(date, str):
        try:
            parsed = datetime.fromisoformat(date.replace("Z", "+00:00"))
            if "T" in date or " " in date:
                result["uploadDate"] = parsed.isoformat()
        except ValueError:
            pass
    duration = data.get("duration")
    if isinstance(duration, int) and not isinstance(duration, bool) and 0 < duration <= 28800:
        result["duration"] = duration
    return result

def render(records):
    root = ET.Element(f"{{{SM}}}urlset")
    for r in records:
        u = ET.SubElement(root, f"{{{SM}}}url")
        ET.SubElement(u, f"{{{SM}}}loc").text = r["url"]
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", r.get("lastmod", "")):
            ET.SubElement(u, f"{{{SM}}}lastmod").text = r["lastmod"]
        v = ET.SubElement(u, f"{{{VID}}}video")
        for tag, key in (("thumbnail_loc", "thumbnail"), ("title", "title"),
                         ("description", "description"), ("player_loc", "player")):
            ET.SubElement(v, f"{{{VID}}}{tag}").text = r[key]
        if r.get("duration"):
            ET.SubElement(v, f"{{{VID}}}duration").text = str(r["duration"])
    ET.indent(root, space="  ")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, default=ROOT / "dist/video-sitemap.xml")
    ap.add_argument("--metadata", type=Path, default=ROOT / "dist/video-metadata.json")
    ap.add_argument("--browser-metadata", type=Path, default=ROOT / "dist/video-metadata.js")
    ap.add_argument("--report", type=Path, default=Path("/tmp/mtf-video-sitemap.report.json"))
    args = ap.parse_args()
    retirement_source = (ROOT / "js/films-retired.js").read_text(encoding="utf-8")
    retired = retired_titles(retirement_source)
    approved = approved_native_replacements(retirement_source)
    source, _, _ = fetch(BASE + "/sitemap.xml")
    films = discover(source)
    def inspect(url):
        try:
            raw, final, robots = fetch(url)
            if final.rstrip("/") != url.rstrip("/"):
                if urlsplit(url).path.rstrip("/") in approved:
                    return "approved-native-mismatch", url, None
                raise ValueError(f"Unexpected redirect to {final}")
            if re.search(r"\b(?:noindex|none)\b", robots, re.I):
                return "noindex", url, None
            status, data = extract(raw, url, retired, approved)
            if data:
                data.setdefault("lastmod", films[url])
            return status, url, data
        except Exception as e:
            return "error", url, str(e)
    records, exclusions, errors = [], [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for status, url, data in pool.map(inspect, films):
            print(f"{status}: {url}" + (f" — {data}" if status == "error" else ""), flush=True)
            if status == "candidate":
                records.append(data)
            elif status == "error":
                errors.append({"url": url, "reason": data})
            else:
                exclusions.append({"url": url, "reason": status})
    report = {"discovered": len(films), "included": len(records), "excluded": exclusions,
              "errors": errors, "playback_verified": False}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Discovered {len(films)}; included {len(records)}; excluded {len(exclusions)}; errors {len(errors)}")
    if errors or not records:
        raise SystemExit("Generation failed; previous sitemap preserved. Review report.")
    # Protect against unexpected source/markup changes causing a large drop.
    if args.output.exists():
        previous = len(ET.parse(args.output).getroot().findall(f"{{{SM}}}url"))
        if len(records) < previous * 0.9:
            raise SystemExit("Entry count fell by more than 10%; review before replacing sitemap.")
    # Reuse previously retrieved dates/durations only for the identical player.
    # This avoids daily API traffic and preserves known metadata during outages.
    previous_metadata = {}
    if args.metadata.exists():
        previous_metadata = json.loads(args.metadata.read_text(encoding="utf-8"))
    def enrich(record):
        previous = previous_metadata.get(record["url"], {})
        same_player = urlsplit(previous.get("player", "")).path == urlsplit(record["player"]).path
        source_hash = parse_qs(urlsplit(record["player"]).query).get("h", [""])[0]
        cached_hash = parse_qs(urlsplit(previous.get("player", "")).query).get("h", [""])[0]
        compatible = same_player and (not source_hash or source_hash == cached_hash)
        cached = {k: previous[k] for k in ("uploadDate", "duration", "player", "oembed_player_checked") if k in previous} if compatible else {}
        if cached.get("oembed_player_checked") and cached.get("uploadDate") and cached.get("duration"):
            return cached, None
        try:
            details = vimeo_metadata(record)
            return {**cached, **details}, None if details.get("uploadDate") else "No upload date returned"
        except Exception as exc:
            return cached, str(exc)
    warnings = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for record, (details, warning) in zip(records, pool.map(enrich, records)):
            record.update(details)
            if warning:
                warnings.append({"url": record["url"], "reason": warning})
    report["vimeo_metadata_warnings"] = warnings
    report["with_upload_date"] = sum(bool(r.get("uploadDate")) for r in records)
    report["with_duration"] = sum(bool(r.get("duration")) for r in records)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f'Vimeo metadata: {report["with_upload_date"]} upload dates; {report["with_duration"]} durations; {len(warnings)} warnings')
    xml = render(records)
    ET.fromstring(xml)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_suffix(".xml.tmp")
    tmp.write_bytes(xml)
    tmp.replace(args.output)
    args.metadata.parent.mkdir(parents=True, exist_ok=True)
    metadata_tmp = args.metadata.with_suffix(".json.tmp")
    metadata_tmp.write_text(json.dumps({r["url"]: r for r in records}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    metadata_tmp.replace(args.metadata)
    js = ("/* Generated by tools/generate-video-sitemap.py. Do not edit. */\n"
          "window.MTF = window.MTF || {};\nwindow.MTF.videoMetadata = "
          + json.dumps({r["url"]: r for r in records}, ensure_ascii=False, indent=2).replace("<", "\\u003c")
          + ";\n")
    args.browser_metadata.parent.mkdir(parents=True, exist_ok=True)
    js_tmp = args.browser_metadata.with_suffix(".js.tmp")
    js_tmp.write_text(js, encoding="utf-8")
    js_tmp.replace(args.browser_metadata)
    print(f"Generated {args.output}")

if __name__ == "__main__":
    main()
