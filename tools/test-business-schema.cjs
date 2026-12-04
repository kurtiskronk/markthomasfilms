const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/site-business-schema.js'), 'utf8');
const window = {};
vm.runInNewContext(source, {window, document: {readyState: 'loading', addEventListener() {}}});
const m = window.MTF.businessSchema;
test('merges only the known business declarations and preserves authoritative ID', () => {
  const c = {'@type': 'Organization', '@id': 'https://www.markthomasfilms.com/#organization', name: 'Mark Thomas Films',
    address: {'@type': 'PostalAddress', addressLocality: 'Seguin', addressRegion: 'TX', addressCountry: 'US'}, foundingDate: '2002'};
  const o = {'@type': 'Organization', legalName: 'Mark Thomas Films', email: 'mark@markthomasfilms.com', telephone: '+1-830-743-2151', sameAs: ['http://instagram.com/markthomasfilms']};
  const l = {'@type': 'LocalBusiness', name: 'Mark Thomas Films', image: 'https://example.com/image.jpg', address: 'Seguin, TX, 78155\nUnited States', openingHours: 'Mo 09:00-17:00'};
  assert.equal(m.role(c), 'canonical');
  assert.equal(m.role(o), 'native-org');
  assert.equal(m.role(l), 'native-local');
  assert.equal(m.role({'@type':'Article', publisher:o}), '');
  const out = m.merge(c,o,l);
  assert.equal(out['@id'], c['@id']);
  assert.equal(out['@type'], 'LocalBusiness');
  assert.equal(out.address.postalCode, '78155');
  assert.equal(out.image, l.image);
  assert.equal(out.telephone, o.telephone);
  assert.equal(out.priceRange, '$3,500+');
  assert.equal(m.merge({...c, priceRange:'Custom'},o,l).priceRange, 'Custom');
  assert.equal(out.foundingDate, '2002');
  assert.equal(out.sameAs[0], 'https://instagram.com/markthomasfilms');
  assert.equal(m.merge(c,o,null), null);
});

test('uses the verified publisher logo only when the native image matches', () => {
  const c = {'@type':'Organization','@id':'https://www.markthomasfilms.com/#organization',name:'Mark Thomas Films',address:{'@type':'PostalAddress'}};
  const image = 'https://static1.squarespace.com/static/6a93177fab3bb776e4354e2b/t/6abd63632124f02c452bdaed/1796316926560/';
  const l = {'@type':'LocalBusiness',name:'Mark Thomas Films',address:'Seguin, TX, 78155',image};
  assert.equal(m.merge(c,null,l).logo, image);
  assert.equal(m.merge(c,null,{...l,image:'https://example.com/photo.jpg'}).logo, undefined);
});
