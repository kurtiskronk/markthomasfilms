const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/films-video-schema.js'), 'utf8');
const window = {location: {pathname: '/films/example'}};
vm.runInNewContext(source, {window, URL, document: {readyState: 'loading', addEventListener() {}}});
const m = window.MTF.filmVideoSchema;
const record = {
  url: 'https://www.markthomasfilms.com/films/example',
  title: 'A & B', description: 'Their wedding film',
  thumbnail: 'https://example.com/thumb.jpg',
  player: 'https://player.vimeo.com/video/123?h=abc',
  uploadDate: '2026-01-01T12:00:00', duration: 922
};
test('schema uses canonical metadata and real runtime', () => {
  const s = m.buildSchema(record);
  assert.equal(s['@type'], 'VideoObject');
  assert.equal(s.duration, 'PT15M22S');
  assert.equal(s.embedUrl, record.player);
  assert.equal(s.uploadDate, record.uploadDate);
  assert.equal(m.durationISO(3600), 'PT1H');
  assert.equal(m.buildSchema({...record, uploadDate: ''}), null);
  assert.equal(m.buildSchema({...record, player: 'https://example.com/video/123'}), null);
});
test('finds existing VideoObject nested in JSON-LD', () => {
  assert.equal(m.containsVideoObject({'@graph': [{'@type': ['Thing', 'https://schema.org/VideoObject']}]}), true);
  assert.equal(m.containsVideoObject({'@type': 'BlogPosting'}), false);
});
test('requires the matching embedded video', () => {
  const content = markup => ({querySelectorAll: () => [{outerHTML: markup}]});
  assert.equal(m.playerPresent(content('<iframe src="https://player.vimeo.com/video/123?h=abc">'), record.player), true);
  assert.equal(m.playerPresent(content('<div data-html="&lt;iframe src=&quot;https://player.vimeo.com/video/123&quot;&gt;">'), record.player), true);
  assert.equal(m.playerPresent(content('<iframe src="https://player.vimeo.com/video/1234">'), record.player), false);
});
