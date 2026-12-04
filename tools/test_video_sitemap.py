import importlib.util
from pathlib import Path
import unittest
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
