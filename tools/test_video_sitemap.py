import importlib.util
from pathlib import Path
import unittest
import json
import tempfile
from unittest.mock import patch
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location("generator", Path(__file__).with_name("generate-video-sitemap.py"))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)

class ExtractionTests(unittest.TestCase):
    def test_prefer_full_description_and_remove_markup(self):
        url = g.BASE + "/films/example"
        raw = f'''<meta itemprop="headline" content="A &amp; B">
        <meta property="og:title" content="A &amp; B &lt;br/&gt; | Mark Thomas Films">
        <meta itemprop="description" content="Truncated">
        <meta name="description" content="A&amp;nbsp;and B &amp;amp; family.">
        <meta property="og:url" content="{url}">
        <meta property="og:image" content="http://example.com/image.jpg">
        <div data-html="&lt;iframe src=&quot;https://player.vimeo.com/video/123?h=abc&amp;amp;app_id=1&quot;&gt;"></div>'''
        status, record = g.extract(raw, url, set())
        self.assertEqual(status, "candidate")
        self.assertEqual(record["title"], "A & B")
        self.assertEqual(record["description"], "A and B & family.")
        self.assertEqual(record["player"], "https://player.vimeo.com/video/123?h=abc")
        self.assertEqual(record["thumbnail"], "https://example.com/image.jpg")
        self.assertEqual(g.extract(raw, url, {"a & b"})[0], "retired")
        self.assertEqual(g.extract(raw.replace("/video/123?", "/video/1225352791?"), url, set())[0], "removed-vimeo-upload")
        record["duration"] = 91
        tree = ET.fromstring(g.render([record]))
        self.assertEqual(tree.findtext(".//{"+g.VID+"}duration"), "91")
        self.assertEqual(tree.findtext(".//{"+g.VID+"}description"), "A and B & family.")

    def test_oembed_hash(self):
        original = "https://player.vimeo.com/video/123"
        markup = '<iframe src="https://player.vimeo.com/video/123?h=abc&amp;app_id=7"></iframe>'
        self.assertEqual(g.oembed_player(markup, original), {"player": original + "?h=abc"})
        self.assertEqual(g.oembed_player(markup.replace("/123?", "/124?"), original), {})
        self.assertEqual(g.oembed_player(markup, original + "?h=xyz"), {})

    def test_explicit_empty_retirement_list(self):
        self.assertEqual(g.retired_titles("const retiredTitles = [];"), set())
        self.assertEqual(g.retired_titles("const retiredTitles = [\n ];"), set())
        self.assertEqual(g.retired_titles("const retiredTitles = ['A & B'];"), {"a & b"})
        with self.assertRaises(ValueError):
            g.retired_titles("const retiredTitles = [unknown];")
        with self.assertRaises(ValueError):
            g.retired_titles("const differentList = [];")

    def test_empty_list_sitemap_excludes_unverified_player(self):
        first, second = [g.BASE + "/films/" + name for name in ("ready", "blank")]
        sitemap = f'<urlset xmlns="{g.SM}"><url><loc>{first}</loc></url><url><loc>{second}</loc></url></urlset>'
        def fake_fetch(url):
            if url.endswith("/sitemap.xml"):
                return sitemap, url, ""
            video_id = "123" if url == first else "456"
            raw = f'<meta itemprop="headline" content="Example"><meta property="og:url" content="{url}"><meta name="description" content="Description"><meta property="og:image" content="https://example.com/image.jpg"><iframe src="https://player.vimeo.com/video/{video_id}"></iframe>'
            return raw, url, ""
        def fake_vimeo(record):
            if record["url"] == second:
                raise ValueError("Vimeo player unavailable")
            return {"oembed_player_checked": True, "uploadDate": "2026-12-31T00:00:00", "duration": 90}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "js").mkdir()
            (root / "js/films-retired.js").write_text("const retiredTitles = [];")
            out, metadata, browser, report = [root / name for name in ("sitemap.xml", "metadata.json", "metadata.js", "report.json")]
            with patch.object(g, "ROOT", root), patch.object(g, "fetch", fake_fetch), patch.object(g, "vimeo_metadata", fake_vimeo), patch("sys.argv", ["generator", "--output", str(out), "--metadata", str(metadata), "--browser-metadata", str(browser), "--report", str(report)]):
                g.main()
            self.assertEqual(list(json.loads(metadata.read_text())), [first])
            self.assertEqual(ET.parse(out).getroot().findall(f"{{{g.SM}}}url")[0].findtext(f"{{{g.SM}}}loc"), first)
            result = json.loads(report.read_text())
            self.assertEqual(result["included"], 1)
            self.assertIn({"url": second, "reason": "unverified-vimeo-player"}, result["excluded"])

    def test_exact_duplicate_pair_uses_only_approved_player(self):
        route = "/films/test-pair"
        url = g.BASE + route
        pairs = {route: {"title": "A & B", "oldBlock": "old-block", "oldId": "123", "newBlock": "new-block", "newId": "456"}}
        source = "const supersededNativePlayers = " + json.dumps(pairs) + ";"
        self.assertEqual(g.superseded_native_players(source), pairs)
        raw = f'<meta itemprop="headline" content="A &amp; B"><meta property="og:url" content="{url}"><meta name="description" content="Description"><meta property="og:image" content="https://example.com/image.jpg"><div id="old-block"><iframe src="https://player.vimeo.com/video/123"></iframe></div><div id="new-block"><iframe src="https://player.vimeo.com/video/456?h=abcd"></iframe></div>'
        self.assertEqual(g.extract(raw, url, set(), pairs)[1]["player"], "https://player.vimeo.com/video/456?h=abcd")
        with self.assertRaises(ValueError):
            g.extract(raw, url, set(), {})
        with self.assertRaises(ValueError):
            g.extract(raw.replace("old-block", "another-block"), url, set(), pairs)
        with self.assertRaises(ValueError):
            g.extract(raw.replace("/video/456", "/video/789"), url, set(), pairs)
