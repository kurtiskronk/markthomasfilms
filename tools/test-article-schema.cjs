const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/site-article-schema.js'), 'utf8');
const window = {};
const element = tag => ({
  tag, attrs: {}, children: [],
  setAttribute(k,v) { this.attrs[k] = v; },
  append(...nodes) { this.children.push(...nodes); },
  appendChild(node) { this.children.push(node); }
});
vm.runInNewContext(source, {window, URL, document: {readyState: 'loading', addEventListener() {}, createElement: element}});
const m = window.MTF.articleSchema;
const url = 'https://www.markthomasfilms.com/films/example';
const a = {'@type':'Article', url, author:'Mark Thomas Films', image:'http://static1.squarespace.com/image.jpg', headline:'Example'};
test('enriches only the matching article authored by Mark Thomas Films', () => {
  const r = m.updateArticle(a, url);
  assert.equal(r.value.author['@type'], 'Organization');
  assert.equal(r.value.author['@id'], undefined);
  const linked = m.updateArticle(a, url, true).value.author;
  assert.equal(linked['@id'], 'https://www.markthomasfilms.com/#organization');
  assert.equal(Object.keys(linked).length, 1);
  assert.equal(r.value.author.url, 'https://www.markthomasfilms.com/');
  assert.equal(r.value.headline, a.headline);
  assert.equal(r.image, 'https://static1.squarespace.com/image.jpg');
  assert.equal(m.updateArticle({...a, author:'Someone Else'}, url), null);
  assert.equal(m.updateArticle(a, url + '-other'), null);
  assert.equal(m.updateArticle({...a, '@type':'VideoObject'}, url), null);
  assert.equal(m.updateArticle({...a, author:{name:'Mark Thomas Films', url:'https://example.com/author'}}, url).changed, false);
  assert.equal(m.httpsImage('javascript:alert(1)'), '');
});
test('adds missing microdata without changing the article body', () => {
  const root = element('article');
  root.querySelectorAll = () => [];
  root.querySelector = () => ({textContent:'Mark Thomas Films'});
  m.supplementBlogPosting(root, 'https://example.com/film.jpg', true);
  assert.equal(root.children.length, 2);
  assert.equal(root.children[0].attrs.itemprop, 'author');
  assert.equal(root.children[0].children[1].href, 'https://www.markthomasfilms.com/');
  assert.equal(root.children[1].attrs.itemprop, 'image');
  root.querySelectorAll = () => [{parentElement:{closest:() => root}}];
  m.supplementBlogPosting(root, 'https://example.com/film.jpg', true);
  assert.equal(root.children.length, 2);
});

test('microdata refers to the shared entity without repeating its URL', () => {
  const root = element('article');
  root.querySelectorAll = () => [];
  root.querySelector = () => ({textContent:'Mark Thomas Films'});
  m.supplementBlogPosting(root, 'https://example.com/film.jpg', true, true);
  assert.equal(root.children[0].attrs.itemid, 'https://www.markthomasfilms.com/#organization');
  assert.equal(root.children[0].children.length, 0);
  assert.equal(root.children[1].attrs.itemprop, 'image');
});
