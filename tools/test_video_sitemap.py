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


class ApprovedNativeRestorationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = (Path(__file__).resolve().parents[1] / "js/films-retired.js").read_text(encoding="utf-8")
        cls.retired = g.retired_titles(source)
        cls.approved = g.approved_native_replacements(source)

    @staticmethod
    def block(block_id, video_id, provider="Vimeo", native=True, host="player.vimeo.com", extra=""):
        import html
        markup = f'<iframe src="https://{host}/video/{video_id}?app_id=122963" width="426" height="240"></iframe>'
        return (f'<div class="sqs-block sqs-block-video" id="{block_id}" data-sqsp-block="{"video" if native else "other"}">'
                f'<div class="sqs-video-wrapper" data-provider-name="{provider}" data-html="{html.escape(markup, quote=True)}">{extra}</div></div>')

    def page(self, path, title, blocks):
        import html
        url = g.BASE + path
        return (f'<meta itemprop="headline" content="{html.escape(title, quote=True)}"><meta property="og:title" content="{html.escape(title, quote=True)}">'
                f'<meta name="description" content="Wedding film"><meta property="og:url" content="{url}">'
                '<meta property="og:image" content="https://example.com/cover.jpg">'
                f'<article><div class="blog-item-content">{blocks}</div></article>')

    def test_all_approved_routes_and_fail_closed_variants(self):
        self.assertGreater(len(self.approved), 0)
        for path, (title, old_block, old_video, new_video) in self.approved.items():
            with self.subTest(path=path):
                url = g.BASE + path
                old = self.block(old_block, old_video)
                new = self.block("block-approved", new_video)
                extract = lambda blocks, page_title=title: g.extract(self.page(path, page_title, blocks), url, self.retired, self.approved)
                for blocks in (old + new, new + old):
                    status, record = extract(blocks)
                    self.assertEqual(status, "candidate")
                    self.assertEqual(record["player"], f"https://player.vimeo.com/video/{new_video}")
                    self.assertNotIn(old_video, record["player"])
                    self.assertIn(new_video, g.render([record]).decode())
                invalid = (
                    old, "", new, old + self.block("block-approved", "9999999999"),
                    old + new + new, old + self.block(old_block, new_video),
                    self.block("block-wrong-original", old_video) + new,
                    old + self.block("block-approved", new_video, provider="YouTube"),
                    old + self.block("block-approved", new_video, native=False),
                    old + self.block("block-approved", new_video, host="player.vimeo.com.example.com"),
                    old + self.block("block-approved", new_video, extra='<iframe src="https://player.vimeo.com/video/9999999999"></iframe>'),
                    old + new + '<iframe src="https://player.vimeo.com/video/9999999999"></iframe>',
                    old + new + '<div class="sqs-video-wrapper" data-provider-name="Vimeo"></div>',
                )
                for blocks in invalid:
                    self.assertEqual(extract(blocks), ("approved-native-mismatch", None))
                self.assertEqual(extract(old + new, "Wrong couple"), ("approved-native-mismatch", None))
                alias = "/films/wrong-alias"
                self.assertEqual(g.extract(self.page(alias, title, old + new), g.BASE + alias, self.retired, self.approved), ("retired", None))
                self.assertEqual(g.extract(self.page(alias, "Different couple", new), g.BASE + alias, self.retired, self.approved), ("approved-player-wrong-route", None))
                noindex = self.page(path, title, old + new) + '<meta name="robots" content="noindex">'
                self.assertEqual(g.extract(noindex, url, self.retired, self.approved), ("noindex", None))
                modified = self.page(path, title, old + new) + '<meta itemprop="dateModified" content="2026-12-29T19:31:28-0600">'
                self.assertEqual(g.extract(modified, url, self.retired, self.approved)[1]["lastmod"], "2026-12-29")
                self.assertIsNone(g.player_url("https://player.vimeo.com/video/" + new_video + "?h=one&h=two"))
                self.assertEqual(g.extract(self.page(alias, title, old + new), url, self.retired, self.approved), ("approved-native-mismatch", None))
                self.assertEqual(g.extract(self.page(alias, "Different couple", old + new), g.BASE + alias, self.retired, self.approved), ("approved-player-wrong-route", None))

    def test_other_retired_title_and_nonretired_existing_behavior(self):
        path = "/films/unaffected"
        url = g.BASE + path
        old = self.block("block-unaffected", "123456")
        self.assertEqual(g.extract(self.page(path, "Kelly & Alejandro", old), url, self.retired, self.approved), ("retired", None))
        status, record = g.extract(self.page(path, "Unrelated couple", old), url, self.retired, self.approved)
        self.assertEqual(status, "candidate")
        self.assertEqual(record["player"], "https://player.vimeo.com/video/123456")
